import {
  Box, Table, Badge, Group, Text, Button, TextInput, Stack, ActionIcon,
  Drawer, Modal, ScrollArea, Tabs, Select, PasswordInput,
  Switch, Textarea, Tooltip, Card, Checkbox, Progress, Skeleton, SimpleGrid, VisuallyHidden
} from '@mantine/core';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useUsersList } from '../../hooks/queries/useUsersList';
import { useSearchParams } from 'react-router-dom';
import { useDebouncedValue } from '@mantine/hooks';
import {
  Search, ShieldAlert, UserCog, Eye, UserPlus, ClipboardList,
  Trash2, Send, Lock, Unlock, Mail, Shield, Building
} from 'lucide-react';
import { useAuth } from '../../core/auth/useAuth';
import {
  TENANT_ADMIN_ASSIGNABLE_ROLES,
  canActorAssignRole,
  canActorDeleteUsers,
  canActorReassignTenant,
  canTenantAdminAssignRole,
} from './rolePolicy';
import { AdminApi } from '../../api/client';
import { formatFormError } from '../../api/apiErrors';
import { FormError, type FormErrorContent } from '../../core/components/FormError';
import { showFormError } from '../../utils/showFormError';
import { notifications } from '@mantine/notifications';
import { TenantScopeBanner } from '../../core/components/TenantScopeBanner';
import { useTenantScope } from '../../hooks/useTenantScope';
import { TenantFilterBanner } from '../../core/components/TenantFilterBanner';
import { useI18n } from '../../i18n/useI18n';

interface UserRow {
  id: number;
  displayId: string;
  name: string;
  email: string;
  tenant: string;
  tenant_id: string | null;
  status: string;
  flags: number;
  role: string;
  avatar: string | null;
  bio: string;
  is_active: boolean;
}

interface TenantRow {
  id: number;
  name: string;
}

interface AuditLogEntry {
  id?: number;
  timestamp: string;
  action: string;
  impersonator_username?: string;
  impersonator?: string;
  target_user_username?: string;
  target_user?: string;
  tenant_id?: string;
  status_code: number;
  ip_address?: string;
}

/** Answers about a bulk job that may be lost in a row before the panel stops asking. */
const BULK_READS_BEFORE_GIVING_UP = 3;

/** A job is going on while it waits and while it works ("running" or "running:<action>"). */
const isBulkJobGoingOn = (status?: string) =>
  status === 'queued' || status === 'running' || Boolean(status?.startsWith('running:'));

export const Users = () => {
  const { t } = useI18n();
  const { user } = useAuth();
  const interpolate = (template: string, vars: Record<string, string | number>) =>
    Object.entries(vars).reduce(
      (acc, [key, value]) => acc.replace(`{${key}}`, String(value)),
      template,
    );
  const [searchParams] = useSearchParams();
  const [tenantsList, setTenantsList] = useState<TenantRow[]>([]);
  const [selectedUser, setSelectedUser] = useState<UserRow | null>(null);
  const [inviteModalOpened, setInviteModalOpened] = useState(false);
  const [createModalOpened, setCreateModalOpened] = useState(false);
  const [deleteConfirmOpened, setDeleteConfirmOpened] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [impersonating, setImpersonating] = useState(false);
  const [impersonateResult, setImpersonateResult] = useState<{ access: string; impersonated_user: string; impersonated_role: string } | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditLogLoading, setAuditLogLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [inviteResult, setInviteResult] = useState<any | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch] = useDebouncedValue(searchQuery, 300);
  
  // Filters
  const [selectedRole, setSelectedRole] = useState<string>('');
  const [selectedTenant, setSelectedTenant] = useState<string>('');

  const urlTenantName = searchParams.get('tenant_name');

  useEffect(() => {
    const tid = searchParams.get('tenant_id');
    if (user?.role === 'TENANT_ADMIN' && user.tenantId) {
      // Tenant scope is authoritative for TENANT_ADMIN; a crafted URL filter
      // must not make the UI/query state claim a different tenant.
      setSelectedTenant(user.tenantId);
    } else if (tid) {
      setSelectedTenant(tid);
    }
  }, [searchParams, user?.role, user?.tenantId]);

  // Cursor pagination (scales to 300k+ without offset scans).
  const pageSize = 25;
  const [cursorStack, setCursorStack] = useState<(string | null)[]>([null]);
  const [cursorIndex, setCursorIndex] = useState(0);
  const currentCursor = cursorStack[cursorIndex] ?? null;

  // Server-side sorting
  const [sortBy, setSortBy] = useState<'id' | 'username' | 'email' | 'role' | 'status' | 'tenant'>('id');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Bulk selection (current cursor page only).
  const [checkedUserIds, setCheckedUserIds] = useState<number[]>([]);
  const [bulkRoleModalOpened, setBulkRoleModalOpened] = useState(false);
  const [bulkChangeRoleForm, setBulkChangeRoleForm] = useState<{
    role: string;
    update_tenant: boolean;
    tenant_id: string;
  }>({ role: 'ATHLETE', update_tenant: false, tenant_id: '' });
  const [bulkJob, setBulkJob] = useState<null | {
    job_id: string;
    status: string;
    progress_pct?: number;
    processed?: number;
    total: number;
    error?: string;
    message?: string;
    action?: string;
    /** Who the job was started for: only they stop being selected at its end. */
    user_ids?: number[];
    /** `processed` when the present tenth began: a screen reader hears only whole tenths. */
    processed_aloud?: number;
  }>(null);

  // Create user form state
  const [createForm, setCreateForm] = useState({
    username: '',
    email: '',
    password: '',
    role: 'ATHLETE',
    tenant_id: '',
  });

  // Edit user drawer form state
  const [editForm, setEditForm] = useState({
    username: '',
    email: '',
    role: '',
    tenant_id: '',
    is_active: true,
    avatar: '',
    bio: '',
    password: '',
  });

  // Invite form state
  const [inviteForm, setInviteForm] = useState({
    email: '',
    name: '',
    role: 'TENANT_MODERATOR',
  });

  // Stable between renders: the rows are built anew whenever this changes.
  const mapUserRow = useCallback((u: {
    id: number;
    username: string;
    email?: string;
    tenant_name?: string;
    tenant_id?: string | null;
    is_active?: boolean;
    role: string;
    avatar?: string | null;
    bio?: string;
  }): UserRow => ({
    id: u.id,
    displayId: `U-${u.id}`,
    name: u.username,
    email: u.email || `${u.username}@sport-platform.com`,
    tenant: u.tenant_name || t.users.globalHq,
    tenant_id: u.tenant_id != null ? String(u.tenant_id) : null,
    status: u.is_active ? t.users.active : t.users.locked,
    flags: 0,
    role: u.role,
    avatar: u.avatar || null,
    bio: u.bio || '',
    is_active: u.is_active ?? true,
  }), [t]);

  const queryClient = useQueryClient();

  // Why the form in the open window was refused. It belongs to that window only.
  const openWindow = deleteConfirmOpened ? 'delete'
    : createModalOpened ? 'create'
    : inviteModalOpened ? 'invite'
    : bulkRoleModalOpened ? 'role'
    : selectedUser ? `edit-${selectedUser.id}`
    : null;
  const openingRef = useRef(0); // a window opened again is another opening
  const openWindowRef = useRef<string | null>(null);
  const [formError, setFormError] = useState<FormErrorContent | null>(null);
  useEffect(() => {
    openingRef.current += 1;
    openWindowRef.current = openWindow;
    setFormError(null);
  }, [openWindow]);
  // One's own password and e-mail need the present password; asked for only when they change.
  const [savedEmail, setSavedEmail] = useState('');
  const [oldPassword, setOldPassword] = useState('');
  const [oldPasswordError, setOldPasswordError] = useState<string | null>(null);
  const oldPasswordRef = useRef<HTMLInputElement>(null);
  const refuseOldPassword = (text: string) => {
    setOldPasswordError(text);
    oldPasswordRef.current?.focus();
  };
  useEffect(() => {
    setOldPassword('');
    setOldPasswordError(null);
  }, [openWindow]);
  /** A late answer may touch the form of its own opening or of a closed window, not one opened again. */
  const mayTouchForm = (opening: number, name: string) =>
    openingRef.current === opening || openWindowRef.current !== name;
  const refuseForm = (opening: number, title: string, err: unknown, fallback: string) => {
    if (openingRef.current === opening) setFormError({ title, text: formatFormError(err, fallback) });
    else showFormError(title, err, fallback); // closed before the answer came
  };

  const usersQueryParams = useMemo(() => ({
    cursor: currentCursor,
    pageSize,
    search: debouncedSearch,
    role: selectedRole,
    tenantId: selectedTenant,
    sortBy,
    sortOrder,
  }), [currentCursor, pageSize, debouncedSearch, selectedRole, selectedTenant, sortBy, sortOrder]);

  const usersQuery = useUsersList(usersQueryParams);
  const usersLoading = usersQuery.isLoading || usersQuery.isFetching;

  const fetchUsers = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['users', 'list'] });
  }, [queryClient]);

  // Only what the current query gave: after a failed one nothing of the last filter stays.
  const usersList = useMemo<UserRow[]>(
    () => (usersQuery.data?.results ?? []).map(mapUserRow),
    [usersQuery.data, mapUserRow],
  );
  const nextCursor = usersQuery.data?.next_cursor ?? null;
  const hasMore = Boolean(usersQuery.data?.has_more);

  // Another page, filter, search or order: nothing stays selected, also before the answer comes.
  useEffect(() => {
    setCheckedUserIds([]);
    setBulkRoleModalOpened(false);
  }, [searchQuery, usersQueryParams]);

  // A user missing from a refreshed list is not selected again when it comes back.
  useEffect(() => {
    if (!usersQuery.data) return;
    setCheckedUserIds((prev) => {
      const kept = prev.filter((id) => usersList.some((row) => row.id === id));
      return kept.length === prev.length ? prev : kept;
    });
  }, [usersQuery.data, usersList]);

  // Reset cursor when filters/sorting change.
  useEffect(() => {
    setCursorStack([null]);
    setCursorIndex(0);
  }, [debouncedSearch, selectedRole, selectedTenant, sortBy, sortOrder]);

  // Poll async bulk actions (redis-backed) until completion.
  useEffect(() => {
    if (!bulkJob?.job_id) return;

    const jobId = bulkJob.job_id;
    const jobUserIds = bulkJob.user_ids ?? [];
    let stopped = false;
    let failedReads = 0;
    const intervalId = setInterval(async () => {
      try {
        const s = await AdminApi.getBulkJobStatus(jobId);
        if (stopped) return;
        failedReads = 0;

        setBulkJob((prev) => {
          if (!prev || prev.job_id !== jobId) return prev;
          const next = { ...prev, ...s, job_id: jobId };
          const tenth = (job: typeof prev) => Math.floor((job.progress_pct ?? 0) / 10);
          const sameTenth = prev.status !== 'queued' && tenth(prev) === tenth(next);
          return { ...next, processed_aloud: sameTenth ? prev.processed_aloud : next.processed };
        });

        if (s.status === 'complete') {
          clearInterval(intervalId);
          if (stopped) return;
          notifications.show({
            title: t.users.bulkActionComplete,
            message: s.message || t.common.success,
            color: 'green',
          });
          // Only the accounts of this job: a selection made meanwhile and an open window stay.
          setCheckedUserIds((ids) => ids.filter((id) => !jobUserIds.includes(id)));
          setBulkJob(null);
          fetchUsers();
        } else if (s.status === 'error') {
          clearInterval(intervalId);
          if (stopped) return;
          showFormError(t.users.bulkActionFailed, { response: { data: { details: s.error || s.message } } }, 'Unknown error');
          setBulkJob(null);
          fetchUsers();
        }
      } catch (err: any) {
        if (stopped) return;
        failedReads += 1;
        if (failedReads < BULK_READS_BEFORE_GIVING_UP) return; // one lost answer is not the end
        clearInterval(intervalId);
        showFormError(t.users.bulkStatusFailed, err, 'Unknown error');
        setBulkJob(null); // nobody asks about it any more
      }
    }, 1500);

    return () => {
      stopped = true;
      clearInterval(intervalId);
    };
  }, [bulkJob?.job_id, fetchUsers]);
  
  useEffect(() => {
    if (user?.role === 'GLOBAL_OWNER') {
      Promise.resolve().then(() => setAuditLogLoading(true));
      AdminApi.getAuditLogs(50)
        .then(data => setAuditLogs(data))
        .catch(err => console.error("Failed to load audit logs:", err))
        .finally(() => setAuditLogLoading(false));
      AdminApi.getTenants()
        .then(data => setTenantsList(data))
        .catch(() => { });
    }
  }, [user]);

  const [drawerUserLoading, setDrawerUserLoading] = useState(false);
  useEffect(() => {
    if (!selectedUser) return;
    let cancelled = false;

    // Instant populate to avoid a blank drawer while we lazily fetch.
    setSavedEmail(selectedUser.email);
    setEditForm({
      username: selectedUser.name,
      email: selectedUser.email,
      role: selectedUser.role,
      tenant_id: selectedUser.tenant_id || '',
      is_active: selectedUser.is_active,
      avatar: selectedUser.avatar || '',
      bio: selectedUser.bio || '',
      password: '',
    });

    setDrawerUserLoading(true);
    AdminApi.getUserDetail(selectedUser.id)
      .then((details: any) => {
        if (cancelled) return;
        setSavedEmail(details.email ?? selectedUser.email);
        setEditForm({
          username: details.username ?? selectedUser.name,
          email: details.email ?? selectedUser.email,
          role: details.role ?? selectedUser.role,
          tenant_id: details.tenant_id ?? '',
          is_active: Boolean(details.is_active),
          avatar: details.avatar ?? '',
          bio: details.bio ?? '',
          password: '',
        });
      })
      .catch(() => {
        notifications.show({
          title: t.users.userLoadFailed,
          message: t.users.userLoadFailedMsg,
          color: 'red',
        });
      })
      .finally(() => {
        if (!cancelled) setDrawerUserLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedUser?.id]);

  const isGlobalOwner = user?.role === 'GLOBAL_OWNER';
  const isTenantAdmin = user?.role === 'TENANT_ADMIN';
  const canDeleteUsers = canActorDeleteUsers(user?.role);
  const isCurrentGlobalOwner = (targetUserId: number) =>
    isGlobalOwner && user?.id === targetUserId;
  const tenantScope = useTenantScope();

  const handleImpersonate = async (targetUserId: number) => {
    setImpersonating(true);
    setImpersonateResult(null);
    try {
      const result = await AdminApi.impersonateUser(targetUserId);
      setImpersonateResult(result);
      localStorage.setItem('impersonation_token', result.access);
      localStorage.setItem('impersonated_user', JSON.stringify({
        username: result.impersonated_user,
        role: result.impersonated_role,
      }));
      notifications.show({
        title: t.users.impersonationActive,
        message: interpolate(t.users.impersonationActiveMsg, { user: result.impersonated_user }),
        color: 'green',
      });
    } catch {
      notifications.show({ title: t.users.impersonationFailed, message: t.users.impersonationFailedMsg, color: 'red' });
    } finally {
      setImpersonating(false);
    }
  };

  const handleCreateUser = async () => {
    if (!createForm.username || !createForm.email || !createForm.password) {
      setFormError({ title: t.users.missingFields, text: t.users.missingFieldsMsg });
      return;
    }
    setFormError(null);
    const opening = openingRef.current;
    setActionLoading(true);
    try {
      await AdminApi.createUser({
        username: createForm.username,
        email: createForm.email,
        password: createForm.password,
        role: createForm.role,
        tenant_id: createForm.role === 'GLOBAL_OWNER' ? undefined : createForm.tenant_id || undefined,
      });
      notifications.show({
        title: t.users.userCreated,
        message: interpolate(t.users.userCreatedMsg, { user: createForm.username }),
        color: 'green',
      });
      // Also after the window was closed: nothing typed, above all the password, waits there.
      if (mayTouchForm(opening, 'create')) {
        setCreateModalOpened(false);
        setCreateForm({ username: '', email: '', password: '', role: 'ATHLETE', tenant_id: '' });
      }
      fetchUsers();
    } catch (err: any) {
      refuseForm(opening, t.common.error, err, t.users.createFailed);
    } finally {
      setActionLoading(false);
    }
  };

  const needsOldPassword = selectedUser != null && selectedUser.id === user?.id
    && (editForm.password !== '' || editForm.email !== savedEmail);

  const handleUpdateUser = async () => {
    if (!selectedUser) return;
    setFormError(null);
    setOldPasswordError(null);
    const opening = openingRef.current;
    setActionLoading(true);
    try {
      const editingCurrentGlobalOwner = isCurrentGlobalOwner(selectedUser.id);
      const updatePayload: any = {
        username: editForm.username,
        email: editForm.email,
        is_active: editingCurrentGlobalOwner ? true : editForm.is_active,
        bio: editForm.bio,
        avatar: editForm.avatar || null,
      };

      if (canActorAssignRole(user?.role, editForm.role)) {
        updatePayload.role = editingCurrentGlobalOwner ? 'GLOBAL_OWNER' : editForm.role;
      }
      if (
        canActorReassignTenant(user?.role)
        && editForm.role !== 'GLOBAL_OWNER'
        && editForm.tenant_id
      ) {
        updatePayload.tenant_id = editForm.tenant_id;
      }
      if (editForm.password) {
        updatePayload.password = editForm.password;
      }
      if (needsOldPassword) {
        updatePayload.old_password = oldPassword;
      }

      await AdminApi.updateUser(selectedUser.id, updatePayload);
      notifications.show({
        title: t.users.userUpdated,
        message: interpolate(t.users.userUpdatedMsg, { user: editForm.username }),
        color: 'green',
      });
      if (openingRef.current === opening) setSelectedUser(null);
      fetchUsers();
    } catch (err: any) {
      const refusal = err?.response?.data?.details?.old_password;
      if (refusal && openingRef.current === opening) {
        refuseOldPassword([refusal].flat().join(' '));
      } else {
        refuseForm(opening, t.users.updateFailed, err, t.users.updateFailedMsg);
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleLockUser = async (userRow: UserRow) => {
    if (isCurrentGlobalOwner(userRow.id)) return;
    try {
      const newStatus = !userRow.is_active;
      await AdminApi.updateUser(userRow.id, { is_active: newStatus });
      notifications.show({
        title: newStatus ? t.users.accountUnlocked : t.users.accountLocked,
        message: interpolate(t.users.accountStatusUpdated, { user: userRow.name }),
        color: newStatus ? 'green' : 'orange'
      });
      fetchUsers();
    } catch (err: any) {
      showFormError(t.common.error, err, t.users.toggleFailed);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget || isCurrentGlobalOwner(deleteTarget.id)) return;
    setFormError(null);
    const opening = openingRef.current;
    setActionLoading(true);
    try {
      await AdminApi.deleteUser(deleteTarget.id);
      // Gone at once, also when the list cannot be refreshed.
      setCheckedUserIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      queryClient.setQueriesData<Awaited<ReturnType<typeof AdminApi.getUsers>>>(
        { queryKey: ['users', 'list'] },
        (page) => page && { ...page, results: page.results.filter((row: { id: number }) => row.id !== deleteTarget.id) },
      );
      notifications.show({
        title: t.users.userDeleted,
        message: interpolate(t.users.userDeletedMsg, { user: deleteTarget.name }),
        color: 'orange',
      });
      if (openingRef.current === opening) {
        setDeleteConfirmOpened(false);
        setDeleteTarget(null);
        setSelectedUser(null);
      }
      fetchUsers();
    } catch (err: any) {
      refuseForm(opening, t.common.error, err, t.users.deleteFailed);
    } finally {
      setActionLoading(false);
    }
  };

  const handleSendInvitation = async () => {
    if (!inviteForm.email) {
      setFormError({ title: t.users.missingEmail, text: t.users.missingEmailMsg });
      return;
    }
    setFormError(null);
    const opening = openingRef.current;
    setActionLoading(true);
    setInviteResult(null);
    try {
      const result = await AdminApi.sendInvitation({
        email: inviteForm.email,
        name: inviteForm.name,
        role: inviteForm.role,
        tenant_id: user?.tenantId || undefined,
      });
      // The sign-in data belong to the address they were made for.
      if (mayTouchForm(opening, 'invite')) setInviteResult(result);
      notifications.show({
        title: t.users.invitationSent,
        message: interpolate(t.users.invitationSentMsg, { email: inviteForm.email }),
        color: 'cyan',
      });
    } catch (err: any) {
      refuseForm(opening, t.common.error, err, t.users.invitationFailed);
    } finally {
      setActionLoading(false);
    }
  };

  const bulkActionName = (job: { action?: string | null; status?: string }) => {
    const action = job.action || job.status?.split(':')[1];
    if (action === 'set_status') return t.users.bulkActionSetStatus;
    if (action === 'change_role') return t.users.bulkActionChangeRole;
    return t.users.bulkAction;
  };
  const bulkProgressText = (job: NonNullable<typeof bulkJob>, aloud = false) => {
    const step = aloud ? 10 : 1;
    const action = bulkActionName(job);
    if (job.status === 'queued') return `${action}: ${t.users.bulkQueued}`;
    return interpolate(t.users.bulkProgress, {
      action,
      percent: Math.floor((job.progress_pct ?? 0) / step) * step,
      done: ((aloud ? job.processed_aloud : job.processed) ?? 0).toLocaleString(),
      total: job.total.toLocaleString(),
    });
  };

  const [activeTab, setActiveTab] = useState<string | null>('users');

  const tenantRoleOptions = isTenantAdmin
    ? [
        { value: '', label: t.users.allRoles },
        { value: 'ATHLETE', label: t.roles.ATHLETE },
        { value: 'TENANT_MODERATOR', label: t.roles.TENANT_MODERATOR },
        { value: 'SPONSOR', label: t.roles.SPONSOR },
        { value: 'TENANT_ADMIN', label: t.roles.TENANT_ADMIN },
      ]
    : [
        { value: '', label: t.users.allRoles },
        { value: 'ATHLETE', label: t.roles.ATHLETE },
        { value: 'TENANT_ADMIN', label: t.roles.TENANT_ADMIN },
        { value: 'TENANT_MODERATOR', label: t.roles.TENANT_MODERATOR },
        { value: 'SPONSOR', label: t.roles.SPONSOR },
        { value: 'GLOBAL_OWNER', label: t.roles.GLOBAL_OWNER },
      ];

  const tenantAssignmentRoleOptions = TENANT_ADMIN_ASSIGNABLE_ROLES.map((role) => ({
    value: role,
    label: t.roles[role],
  }));

  const createRoleOptions = isTenantAdmin
    ? tenantAssignmentRoleOptions
    : [
        { value: 'ATHLETE', label: t.roles.ATHLETE },
        { value: 'TENANT_MODERATOR', label: t.roles.TENANT_MODERATOR },
        { value: 'TENANT_ADMIN', label: t.roles.TENANT_ADMIN },
        { value: 'SPONSOR', label: t.roles.SPONSOR },
      ];

  const inviteRoleOptions = isTenantAdmin
    ? tenantAssignmentRoleOptions
    : [
        { value: 'TENANT_MODERATOR', label: t.roles.TENANT_MODERATOR },
        { value: 'TENANT_ADMIN', label: t.roles.TENANT_ADMIN },
      ];

  const globalAssignmentRoleOptions = [
    { value: 'ATHLETE', label: t.roles.ATHLETE },
    { value: 'TENANT_MODERATOR', label: t.roles.TENANT_MODERATOR },
    { value: 'TENANT_ADMIN', label: t.roles.TENANT_ADMIN },
    { value: 'SPONSOR', label: t.roles.SPONSOR },
    { value: 'GLOBAL_OWNER', label: t.roles.GLOBAL_OWNER },
  ];

  const bulkRoleOptions = isTenantAdmin
    ? tenantAssignmentRoleOptions
    : globalAssignmentRoleOptions;

  const selectedRoleIsLockedForTenantAdmin =
    isTenantAdmin && selectedUser != null && !canTenantAdminAssignRole(selectedUser.role);
  const selectedUserIsCurrentGlobalOwner =
    selectedUser != null && isCurrentGlobalOwner(selectedUser.id);
  // While the list is loading its rows are not shown, so none of them can be acted on.
  const visibleSelectableUserIds = (usersLoading ? [] : usersList)
    .filter((candidate) => !isCurrentGlobalOwner(candidate.id))
    .map((candidate) => candidate.id);
  const selectedUserIds = visibleSelectableUserIds.filter((id) => checkedUserIds.includes(id));
  const allVisibleSelectableSelected =
    visibleSelectableUserIds.length > 0
    && visibleSelectableUserIds.every((id) => selectedUserIds.includes(id));
  const someVisibleSelectableSelected =
    visibleSelectableUserIds.some((id) => selectedUserIds.includes(id));

  const editRoleOptions = selectedRoleIsLockedForTenantAdmin && selectedUser
    ? [
        {
          value: selectedUser.role,
          label: t.roles[selectedUser.role as keyof typeof t.roles] ?? selectedUser.role,
          disabled: true,
        },
        ...tenantAssignmentRoleOptions,
      ]
    : isTenantAdmin
      ? tenantAssignmentRoleOptions
      : globalAssignmentRoleOptions;

  return (
    <Box style={{ display: 'flex', flexDirection: 'column', gap: '20px', height: '100%' }}>
      {isGlobalOwner && selectedTenant && (
        <TenantFilterBanner
          tenantId={selectedTenant}
          tenantName={
            urlTenantName
            ?? tenantsList.find((t) => String(t.id) === selectedTenant)?.name
          }
          onClearPath="/owner/users"
        />
      )}
      {isTenantAdmin && (
        <TenantScopeBanner
          tenantId={tenantScope.tenantId ?? user?.tenantId}
          tenantName={tenantScope.tenantName}
        />
      )}
      <Tabs value={activeTab} onChange={setActiveTab}>
        <Tabs.List>
          <Tabs.Tab value="users" leftSection={<UserCog size={16} />}>{t.users.registryTab}</Tabs.Tab>
          {isGlobalOwner && (
            <Tabs.Tab value="audit" leftSection={<ClipboardList size={16} />}>
              {t.users.auditTab} {auditLogs.length > 0 && `(${auditLogs.length})`}
            </Tabs.Tab>
          )}
        </Tabs.List>

        <Tabs.Panel value="users" pt="md">
          <Stack gap="md">
            <Group justify="space-between" align="flex-end">
              {/* One under another on a narrow screen: nothing is cut and the page keeps its width. */}
              <SimpleGrid cols={{ base: 1, xs: 2, lg: isGlobalOwner ? 4 : 3 }} spacing="sm" style={{ flex: '1 1 240px', minWidth: 0 }}>
                <TextInput
                  placeholder={isGlobalOwner ? t.users.searchGlobal : t.users.searchTenant}
                  leftSection={<Search size={14} />}
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.currentTarget.value);
                  }}
                />
                <Select
                  placeholder={t.users.roleFilter}
                  data={tenantRoleOptions}
                  value={selectedRole}
                  onChange={(v) => {
                    setSelectedRole(v || '');
                  }}
                  clearable
                  clearButtonProps={{ 'aria-label': t.common.clear }}
                />
                <Select
                  placeholder={t.users.sort}
                  data={[
                    { value: 'id_desc', label: 'Newest (ID desc)' },
                    { value: 'id_asc', label: 'Oldest (ID asc)' },
                    { value: 'username_asc', label: 'Username A-Z' },
                    { value: 'username_desc', label: 'Username Z-A' },
                    { value: 'email_asc', label: 'Email A-Z' },
                    { value: 'email_desc', label: 'Email Z-A' },
                    { value: 'role_asc', label: 'Role (A-Z)' },
                    { value: 'status_desc', label: 'Status: Active first' },
                    { value: 'tenant_asc', label: 'Tenant (A-Z)' },
                  ]}
                  value={`${sortBy}_${sortOrder}`}
                  onChange={(v) => {
                    if (!v) return;
                    const [nextSortBy, nextSortOrder] = String(v).split('_');
                    setSortBy(nextSortBy as any);
                    setSortOrder(nextSortOrder as any);
                  }}
                />
                {isGlobalOwner && (
                  <Select
                    placeholder={t.users.tenantFilter}
                    data={[
                      { value: '', label: t.users.allTenants },
                      ...tenantsList.map(t => ({ value: String(t.id), label: t.name }))
                    ]}
                    value={selectedTenant}
                    onChange={(v) => {
                      setSelectedTenant(v || '');
                    }}
                    clearable
                    clearButtonProps={{ 'aria-label': t.common.clear }}
                  />
                )}
              </SimpleGrid>
              <Group>
                <Button
                  leftSection={<UserPlus size={16} />}
                  variant="filled"
                  color="cyan.9"
                  onClick={() => setCreateModalOpened(true)}
                >
                  {t.users.createUser}
                </Button>
                <Button
                  leftSection={<Send size={16} />}
                  variant="light"
                  color="violet"
                  onClick={() => setInviteModalOpened(true)}
                >
                  {t.users.inviteStaff}
                </Button>
              </Group>
            </Group>

            <Group justify="space-between">
              <Text size="sm" c="dimmed">
                {usersLoading
                  ? t.users.loadingUsers
                  : `${interpolate(t.users.showingUsers, { count: usersList.length.toLocaleString() })}${hasMore ? ` ${t.users.moreAvailable}` : ''}`}
              </Text>
            </Group>

            {selectedUserIds.length > 0 && (
              <Card
                withBorder
                padding="md"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <Group justify="space-between" align="center">
                  <Text size="sm" c="dimmed">
                    {interpolate(t.users.selectedUsers, { count: selectedUserIds.length.toLocaleString() })}
                  </Text>
                  <Group gap="sm" wrap="nowrap">
                    <Button
                      size="xs"
                      variant="default"
                      leftSection={<Lock size={14} color="var(--mantine-color-orange-8)" />}
                      onClick={() => {
                        AdminApi.bulkSetStatus({ user_ids: selectedUserIds, is_active: false })
                          .then((res) => {
                            setBulkJob({ total: selectedUserIds.length, ...res, action: 'set_status', user_ids: selectedUserIds });
                            notifications.show({
                              title: t.users.bulkLockStarted,
                              message: `Job ${res.job_id} queued.`,
                              color: 'orange',
                            });
                          })
                          .catch((err) => {
                            showFormError(t.users.bulkLockFailed, err, 'Unknown error');
                          });
                      }}
                    >
                      {t.users.lock}
                    </Button>
                    <Button
                      size="xs"
                      variant="default"
                      leftSection={<Unlock size={14} color="var(--mantine-color-green-8)" />}
                      onClick={() => {
                        AdminApi.bulkSetStatus({ user_ids: selectedUserIds, is_active: true })
                          .then((res) => {
                            setBulkJob({ total: selectedUserIds.length, ...res, action: 'set_status', user_ids: selectedUserIds });
                            notifications.show({
                              title: t.users.bulkUnlockStarted,
                              message: `Job ${res.job_id} queued.`,
                              color: 'green',
                            });
                          })
                          .catch((err) => {
                            showFormError(t.users.bulkUnlockFailed, err, 'Unknown error');
                          });
                      }}
                    >
                      {t.users.unlock}
                    </Button>
                    <Button size="xs" variant="light" color="cyan" leftSection={<Shield size={14} />} onClick={() => setBulkRoleModalOpened(true)}>
                      {t.users.changeRole}
                    </Button>
                  </Group>
                </Group>
              </Card>
            )}

            {/* Apart from the selection: a job goes on when the list changes. */}
            {bulkJob?.job_id && isBulkJobGoingOn(bulkJob.status) && (
              <Card withBorder padding="md" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
                <Text size="xs" c="dimmed" aria-hidden>{bulkProgressText(bulkJob)}</Text>
                <Progress value={bulkJob.progress_pct ?? 0} size="sm" mt="xs" aria-label={t.users.bulkAction} />
                {/* Read out in steps of a tenth, not at every answer. */}
                <VisuallyHidden role="status">{bulkProgressText(bulkJob, true)}</VisuallyHidden>
              </Card>
            )}

            <Card withBorder padding="md" style={{ background: 'var(--surface)' }}>
              <Table.ScrollContainer minWidth={720} type="native">
              <Table verticalSpacing="sm" highlightOnHover>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th style={{ width: '44px' }}>
                      <Checkbox
                        aria-label={t.common.selectAll}
                        checked={allVisibleSelectableSelected}
                        indeterminate={someVisibleSelectableSelected && !allVisibleSelectableSelected}
                        onChange={(e) => {
                          const checked = e.currentTarget.checked;
                          if (checked) {
                            setCheckedUserIds((prev) => Array.from(new Set([...prev, ...visibleSelectableUserIds])));
                          } else {
                            setCheckedUserIds((prev) => prev.filter((id) => !visibleSelectableUserIds.includes(id)));
                          }
                        }}
                      />
                    </Table.Th>
                    <Table.Th>{t.users.userId}</Table.Th>
                    <Table.Th>{t.users.identity}</Table.Th>
                    <Table.Th>{t.users.cityTenant}</Table.Th>
                    <Table.Th>{t.users.systemRole}</Table.Th>
                    <Table.Th>{t.users.status}</Table.Th>
                    <Table.Th style={{ width: '100px' }}></Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {usersLoading ? (
                    <Table.Tr>
                      <Table.Td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-tertiary)' }}>
                        {t.users.loading}
                      </Table.Td>
                    </Table.Tr>
                  ) : usersList.length === 0 ? (
                    <Table.Tr>
                      <Table.Td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-tertiary)' }}>
                        {usersQuery.isError ? t.users.loadFailed : t.users.noUsers}
                      </Table.Td>
                    </Table.Tr>
                  ) : (
                    usersList.map((u) => (
                      <Table.Tr key={u.id}>
                        <Table.Td>
                          <Checkbox
                            aria-label={`${t.common.selectAll} ${u.displayId}`}
                            checked={selectedUserIds.includes(u.id)}
                            disabled={isCurrentGlobalOwner(u.id)}
                            onChange={(e) => {
                              if (isCurrentGlobalOwner(u.id)) return;
                              const checked = e.currentTarget.checked;
                              setCheckedUserIds((prev) => {
                                if (checked) return Array.from(new Set([...prev, u.id]));
                                return prev.filter((id) => id !== u.id);
                              });
                            }}
                          />
                        </Table.Td>
                        <Table.Td><Text size="sm" ff="monospace" c="dimmed">{u.displayId}</Text></Table.Td>
                        <Table.Td>
                          <Stack gap={0}>
                            <Text size="sm" fw={600}>{u.name}</Text>
                            <Text size="xs" c="dimmed">{u.email}</Text>
                          </Stack>
                        </Table.Td>
                        <Table.Td><Text size="sm">{u.tenant}</Text></Table.Td>
                        <Table.Td>
                          <Badge color={
                            u.role === 'GLOBAL_OWNER' ? 'red' :
                            u.role === 'TENANT_ADMIN' ? 'blue' :
                            u.role === 'TENANT_MODERATOR' ? 'violet' :
                            u.role === 'SPONSOR' ? 'grape' : 'cyan'
                          } variant="light" size="xs">
                            {u.role}
                          </Badge>
                        </Table.Td>
                        <Table.Td>
                          <Group gap="xs">
                            <Badge color={u.is_active ? 'green' : 'orange'} variant="light" size="xs" c="var(--mantine-color-text)">
                              {u.is_active ? t.users.active : t.users.locked}
                            </Badge>
                            {!isCurrentGlobalOwner(u.id) && (
                              <Tooltip label={u.is_active ? t.users.lockAccount : t.users.unlockAccount}>
                                <ActionIcon
                                  variant="subtle"
                                  size="sm"
                                  color={u.is_active ? 'orange' : 'green'}
                                  aria-label={`${u.is_active ? t.users.lockAccount : t.users.unlockAccount} ${u.name}`}
                                  onClick={() => handleToggleLockUser(u)}
                                >
                                  {u.is_active ? <Lock size={12} /> : <Unlock size={12} />}
                                </ActionIcon>
                              </Tooltip>
                            )}
                          </Group>
                        </Table.Td>
                        <Table.Td>
                          <Group gap={4} justify="flex-end">
                            <Tooltip label={t.users.editProfile}>
                              <ActionIcon variant="subtle" color="cyan" aria-label={`${t.users.editProfile} ${u.name}`} onClick={() => setSelectedUser(u)}><Eye size={16} /></ActionIcon>
                            </Tooltip>
                            {canDeleteUsers && !isCurrentGlobalOwner(u.id) && (
                              <Tooltip label={t.users.deleteUser}>
                                <ActionIcon
                                  variant="subtle"
                                  color="red"
                                  aria-label={`${t.users.deleteUser} ${u.name}`}
                                  onClick={() => {
                                    setDeleteTarget(u);
                                    setDeleteConfirmOpened(true);
                                  }}
                                >
                                  <Trash2 size={14} />
                                </ActionIcon>
                              </Tooltip>
                            )}
                          </Group>
                        </Table.Td>
                      </Table.Tr>
                    ))
                  )}
                </Table.Tbody>
              </Table>
              </Table.ScrollContainer>
            </Card>

            <Group justify="space-between" mt="md">
              <Button
                variant="light"
                onClick={() => cursorIndex > 0 && setCursorIndex((i) => i - 1)}
                disabled={cursorIndex <= 0 || usersLoading}
              >
                {t.users.previous}
              </Button>
              <Button
                variant="light"
                onClick={() => {
                  if (!nextCursor) return;
                  setCursorStack((prev) => [...prev.slice(0, cursorIndex + 1), nextCursor]);
                  setCursorIndex((i) => i + 1);
                }}
                disabled={!nextCursor || usersLoading}
              >
                {t.users.next}
              </Button>
            </Group>
          </Stack>
        </Tabs.Panel>

        {isGlobalOwner && (
          <Tabs.Panel value="audit" pt="md">
            <Stack gap="md">
              {auditLogLoading ? (
                <Text c="dimmed">{t.users.auditLoading}</Text>
              ) : auditLogs.length === 0 ? (
                <Text c="dimmed">{t.users.auditEmpty}</Text>
              ) : (
                <Card withBorder padding="md" style={{ background: 'var(--surface)' }}>
                  <ScrollArea style={{ height: '600px' }}>
                    <Table verticalSpacing="xs" highlightOnHover>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>{t.users.timestamp}</Table.Th>
                          <Table.Th>{t.users.action}</Table.Th>
                          <Table.Th>{t.users.impersonator}</Table.Th>
                          <Table.Th>{t.users.targetUser}</Table.Th>
                          <Table.Th>{t.users.tenantId}</Table.Th>
                          <Table.Th>{t.users.status}</Table.Th>
                          <Table.Th>{t.users.ip}</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {auditLogs.map((log: AuditLogEntry, idx: number) => (
                          <Table.Tr key={log.id || idx}>
                            <Table.Td><Text size="xs" ff="monospace">{new Date(log.timestamp).toLocaleString()}</Text></Table.Td>
                            <Table.Td><Text size="xs" style={{ maxWidth: '250px', wordBreak: 'break-word' }}>{log.action}</Text></Table.Td>
                            <Table.Td><Text size="xs">{log.impersonator_username || log.impersonator || '-'}</Text></Table.Td>
                            <Table.Td><Text size="xs">{log.target_user_username || log.target_user || '-'}</Text></Table.Td>
                            <Table.Td><Text size="xs" ff="monospace">{log.tenant_id || '-'}</Text></Table.Td>
                            <Table.Td><Badge size="xs" color={log.status_code < 400 ? 'green' : 'red'} variant="light">{log.status_code}</Badge></Table.Td>
                            <Table.Td><Text size="xs" ff="monospace">{log.ip_address || '-'}</Text></Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </ScrollArea>
                </Card>
              )}
            </Stack>
          </Tabs.Panel>
        )}
      </Tabs>

      {/* User Detail & Interactive Profile Editor Drawer */}
      <Drawer
        opened={!!selectedUser}
        onClose={() => {
          setSelectedUser(null);
          setImpersonateResult(null);
        }}
        position="right"
        size="lg"
        closeButtonProps={{ 'aria-label': t.common.close }}
        title={<Text fw={700} size="lg">{t.users.modifyProfile}</Text>}
        styles={{ content: { background: 'var(--surface-secondary)' }, header: { background: 'transparent' } }}
      >
        {selectedUser && (
          <ScrollArea style={{ height: 'calc(100vh - 80px)' }} offsetScrollbars>
            {drawerUserLoading ? (
              <Stack gap="md" p="md">
                <Skeleton height={72} radius="md" />
                {[...Array(4)].map((_, i) => (
                  <Skeleton key={i} height={140} radius="md" />
                ))}
                <Skeleton height={44} radius="md" />
              </Stack>
            ) : (
            <Stack gap="xl" p="md">
              {/* Profile Card Summary */}
              <Card withBorder padding="md" style={{ background: 'var(--surface)' }}>
                <Group gap="md">
                  <Box
                    w={48} h={48}
                    style={{
                      borderRadius: 12,
                      background: 'var(--brand-gradient)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}
                  >
                    {editForm.is_active ? <Unlock size={24} color="white" /> : <Lock size={24} color="white" />}
                  </Box>
                  <Stack gap={2}>
                    <Text fw={700} size="md">{selectedUser.name}</Text>
                    <Text size="xs" c="dimmed">{selectedUser.email}</Text>
                  </Stack>
                </Group>
              </Card>

              {/* Edit Identity Information Section */}
              <Card withBorder padding="md" style={{ background: 'var(--surface)' }}>
                <Stack gap="sm">
                  <Text fw={700} size="sm" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Shield size={16} color="cyan" /> {t.users.identityConfig}
                  </Text>
                  
                  <TextInput
                    label={t.users.username}
                    value={editForm.username}
                    onChange={(e) => setEditForm({ ...editForm, username: e.target.value })}
                    required
                  />
                  <TextInput
                    label={t.users.emailAddress}
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    required
                    leftSection={<Mail size={14} />}
                  />
                  <Select
                    label={t.users.systemRole}
                    value={editForm.role}
                    onChange={(v) => setEditForm({ ...editForm, role: v || 'ATHLETE' })}
                    data={editRoleOptions}
                    disabled={selectedRoleIsLockedForTenantAdmin || selectedUserIsCurrentGlobalOwner}
                  />
                  {isGlobalOwner && editForm.role !== 'GLOBAL_OWNER' && (
                    <Select
                    label={t.users.assignedTenant}
                      value={editForm.tenant_id}
                      onChange={(v) => setEditForm({ ...editForm, tenant_id: v || '' })}
                      data={tenantsList.map((t: TenantRow) => ({ value: String(t.id), label: t.name }))}
                      clearable
                      clearButtonProps={{ 'aria-label': t.common.clear }}
                      leftSection={<Building size={14} />}
                    />
                  )}
                  <Group justify="space-between" mt="xs">
                    <Text size="sm" fw={500}>{t.users.accountStatus}</Text>
                    <Switch
                      checked={editForm.is_active}
                      onChange={(e) => setEditForm({ ...editForm, is_active: e.currentTarget.checked })}
                      color="cyan"
                      disabled={selectedUserIsCurrentGlobalOwner}
                    />
                  </Group>
                </Stack>
              </Card>

              {/* Avatars & Biography Customization Section */}
              <Card withBorder padding="md" style={{ background: 'var(--surface)' }}>
                <Stack gap="sm">
                  <Text fw={700} size="sm" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {t.users.customBranding}
                  </Text>
                  <TextInput
                    label={t.users.avatarUrl}
                    value={editForm.avatar}
                    placeholder={t.users.avatarPlaceholder}
                    onChange={(e) => setEditForm({ ...editForm, avatar: e.target.value })}
                  />
                  <Textarea
                    label={t.users.bio}
                    placeholder={t.users.bioPlaceholder}
                    minRows={3}
                    maxRows={6}
                    value={editForm.bio}
                    onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                  />
                </Stack>
              </Card>

              {/* Password Management */}
              <Card withBorder padding="md" style={{ background: 'var(--surface)' }}>
                <Stack gap="sm">
                  <Text fw={700} size="sm">{t.users.securityCredentials}</Text>
                  <PasswordInput
                    label={t.users.forceResetPassword}
                    placeholder={t.users.forceResetPasswordPlaceholder}
                    value={editForm.password}
                    onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                  />
                  {needsOldPassword ? (
                    <PasswordInput
                      ref={oldPasswordRef}
                      label={t.users.currentPassword}
                      description={t.users.currentPasswordHint}
                      autoComplete="current-password"
                      required
                      value={oldPassword}
                      error={oldPasswordError}
                      aria-invalid={oldPasswordError ? true : undefined}
                      onChange={(e) => setOldPassword(e.target.value)}
                    />
                  ) : null}
                </Stack>
              </Card>

              {/* Save & Impersonation Buttons */}
              <Stack gap="sm">
                <FormError error={formError} />
                <Button color="cyan.9" fullWidth onClick={handleUpdateUser} loading={actionLoading}>
                  {t.users.saveProfile}
                </Button>

                {user?.role === 'GLOBAL_OWNER' && (
                  <Box mt="md">
                    <Text fw={700} size="sm" mb="xs">{t.users.impersonationSandbox}</Text>
                    {impersonateResult ? (
                      <Stack gap="sm" p="sm" style={{ background: 'rgba(0,255,0,0.08)', borderRadius: '6px' }}>
                        <Text size="sm" c="green">
                          {interpolate(t.users.impersonatingUser, { user: impersonateResult.impersonated_user })}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {t.users.impersonationSessionDesc}
                        </Text>
                        <Button size="xs" variant="light" color="red" onClick={() => {
                          localStorage.removeItem('impersonation_token');
                          localStorage.removeItem('impersonated_user');
                          setImpersonateResult(null);
                        }}>{t.users.endImpersonation}</Button>
                      </Stack>
                    ) : (
                      <Button
                        variant="default"
                        leftSection={<ShieldAlert size={16} color="var(--mantine-color-orange-8)" />}
                        fullWidth
                        loading={impersonating}
                        onClick={() => handleImpersonate(selectedUser.id)}
                      >
                        {impersonating ? t.users.connectingSession : t.users.launchImpersonation}
                      </Button>
                    )}
                  </Box>
                )}
              </Stack>
            </Stack>
            )}
          </ScrollArea>
        )}
      </Drawer>

      {/* Create User Modal */}
      <Modal opened={createModalOpened} onClose={() => setCreateModalOpened(false)} closeButtonProps={{ 'aria-label': t.common.close }} title={<Text fw={700}>{t.users.createUserTitle}</Text>} centered size="md">
        <Stack gap="md">
          <TextInput label={t.users.username} value={createForm.username} onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })} required />
          <TextInput label={t.users.emailAddress} value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} required />
          <PasswordInput label={t.users.password} value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} required />
          <Select
            label={t.users.newRole}
            value={createForm.role}
            onChange={(v) => setCreateForm({ ...createForm, role: v || 'ATHLETE' })}
            data={createRoleOptions}
          />
          {isGlobalOwner && createForm.role !== 'GLOBAL_OWNER' && (
            <Select label={t.users.tenant} value={createForm.tenant_id} onChange={(v) => setCreateForm({ ...createForm, tenant_id: v || '' })} data={tenantsList.map((t: TenantRow) => ({ value: String(t.id), label: t.name }))} clearable clearButtonProps={{ 'aria-label': t.common.clear }} />
          )}
          <FormError error={formError} />
          <Button fullWidth onClick={handleCreateUser} color="cyan.9" loading={actionLoading}>{t.users.createUser}</Button>
        </Stack>
      </Modal>

      {/* Invite Modal */}
      <Modal opened={inviteModalOpened} onClose={() => { setInviteModalOpened(false); setInviteResult(null); }} closeButtonProps={{ 'aria-label': t.common.close }} title={<Text fw={700}>{t.users.inviteTitle}</Text>} centered size="md">
        <Stack gap="md">
          <TextInput label={t.users.emailAddress} value={inviteForm.email} onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })} placeholder="moderator@city.gov" required />
          <TextInput label={t.users.fullName} value={inviteForm.name} onChange={(e) => setInviteForm({ ...inviteForm, name: e.target.value })} placeholder={t.users.fullNamePlaceholder} />
          <Select
            label={t.users.newRole}
            value={inviteForm.role}
            onChange={(v) => setInviteForm({ ...inviteForm, role: v || 'TENANT_MODERATOR' })}
            data={inviteRoleOptions}
          />
          <FormError error={formError} />
          {inviteResult ? (
            <Stack gap="xs" p="sm" style={{ background: 'rgba(0,255,0,0.08)', borderRadius: '6px' }}>
              <Text size="sm" c="green">{t.users.invitationCreated}</Text>
              <Text size="xs">{t.users.invitationUsername}: <b>{inviteResult.username}</b></Text>
              <Text size="xs">{t.users.invitationPassword}: <b>{inviteResult.temporary_password}</b></Text>
              <Text size="xs" c="dimmed">{t.users.invitationShare}</Text>
            </Stack>
          ) : (
            <Button fullWidth onClick={handleSendInvitation} color="violet.8" loading={actionLoading}>
              {t.users.generateInvitation}
            </Button>
          )}
        </Stack>
      </Modal>

      {/* Bulk Change Role Modal */}
      <Modal
        opened={bulkRoleModalOpened}
        onClose={() => setBulkRoleModalOpened(false)}
        closeButtonProps={{ 'aria-label': t.common.close }}
        title={<Text fw={700}>{t.users.changeRoleSelected}</Text>}
        centered
        size="md"
      >
        <Stack gap="md">
          <Text size="sm" c="dimmed">
            {interpolate(t.users.selectedCount, { count: selectedUserIds.length.toLocaleString() })}
          </Text>

          <Select
            label={t.users.newRole}
            value={bulkChangeRoleForm.role}
            onChange={(v) => {
              const role = v || 'ATHLETE';
              setBulkChangeRoleForm((prev) => ({
                ...prev,
                role,
                // GLOBAL_OWNER always clears tenant on the backend.
                update_tenant: role === 'GLOBAL_OWNER' ? false : prev.update_tenant,
                tenant_id: role === 'GLOBAL_OWNER' ? '' : prev.tenant_id,
              }));
            }}
            data={bulkRoleOptions}
          />

          {isGlobalOwner && bulkChangeRoleForm.role !== 'GLOBAL_OWNER' && (
            <>
              <Checkbox
                checked={bulkChangeRoleForm.update_tenant}
                onChange={(e) => {
                  const checked = e.currentTarget.checked;
                  setBulkChangeRoleForm((prev) => ({
                    ...prev,
                    update_tenant: checked,
                    tenant_id: checked ? prev.tenant_id : '',
                  }));
                }}
                label={t.users.updateTenantForAll}
                description={t.users.updateTenantDesc}
              />

              {bulkChangeRoleForm.update_tenant && (
                <Select
                  label={t.users.tenant}
                  placeholder={t.users.pickTenant}
                  value={bulkChangeRoleForm.tenant_id}
                  onChange={(v) => setBulkChangeRoleForm((prev) => ({ ...prev, tenant_id: v || '' }))}
                  data={tenantsList.map((t) => ({ value: String(t.id), label: t.name }))}
                  clearable
                  clearButtonProps={{ 'aria-label': t.common.clear }}
                />
              )}
            </>
          )}

          <FormError error={formError} />
          <Group justify="flex-end">
            <Button variant="subtle" onClick={() => setBulkRoleModalOpened(false)}>
              {t.users.cancel}
            </Button>
            <Button
              color="cyan.9"
              disabled={selectedUserIds.length === 0}
              onClick={async () => {
                if (selectedUserIds.length === 0) return;
                if (isGlobalOwner && bulkChangeRoleForm.role !== 'GLOBAL_OWNER' && bulkChangeRoleForm.update_tenant) {
                  if (!bulkChangeRoleForm.tenant_id) {
                    setFormError({ title: t.users.tenantRequired, text: t.users.tenantRequiredMsg });
                    return;
                  }
                }
                setFormError(null);
                const opening = openingRef.current;
                try {
                  const res = await AdminApi.bulkChangeRole({
                    user_ids: selectedUserIds,
                    role: bulkChangeRoleForm.role,
                    update_tenant:
                      isGlobalOwner && bulkChangeRoleForm.role !== 'GLOBAL_OWNER'
                        ? bulkChangeRoleForm.update_tenant
                        : false,
                    tenant_id:
                      isGlobalOwner && bulkChangeRoleForm.update_tenant
                        ? bulkChangeRoleForm.tenant_id
                        : null,
                  });
                  setBulkJob({ total: selectedUserIds.length, ...res, action: 'change_role', user_ids: selectedUserIds });
                  if (openingRef.current === opening) setBulkRoleModalOpened(false);
                  notifications.show({
                    title: t.users.bulkRoleStarted,
                    message: `Job ${res.job_id} queued.`,
                    color: 'cyan',
                  });
                } catch (err: any) {
                  refuseForm(opening, t.users.bulkRoleFailed, err, 'Unknown error');
                }
              }}
            >
              {t.users.startJob}
            </Button>
          </Group>
        </Stack>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal opened={deleteConfirmOpened} onClose={() => setDeleteConfirmOpened(false)} closeButtonProps={{ 'aria-label': t.common.close }} title={<Text fw={700}>{t.users.deleteConfirmTitle}</Text>} centered size="sm">
        <Stack gap="md">
          <Text size="sm">
            {interpolate(t.users.deleteConfirmDesc, { name: deleteTarget?.name || '', email: deleteTarget?.email || '' })}
          </Text>
          <FormError error={formError} />
          <Group justify="flex-end">
            <Button variant="subtle" onClick={() => setDeleteConfirmOpened(false)}>{t.users.cancel}</Button>
            <Button color="red.9" onClick={handleDeleteUser} loading={actionLoading}>{t.users.delete}</Button>
          </Group>
        </Stack>
      </Modal>
    </Box>
  );
};
