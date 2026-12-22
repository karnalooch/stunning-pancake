import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Anchor, Badge, Box, Button, Group, Modal, Paper, Select, Skeleton, Stack, Table, Text, Title } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { IconUserMinus, IconUserPlus } from '@tabler/icons-react';
import { AdminApi, apiClient } from '../../api/client';
import { formatFormError } from '../../api/apiErrors';
import { useAuth } from '../../core/auth/useAuth';
import { FormError, type FormErrorContent } from '../../core/components/FormError';
import { useI18n } from '../../i18n/useI18n';
import { showFormError } from '../../utils/showFormError';

interface Person {
    id: number;
    username: string;
    email: string;
    role: string;
}

interface Department {
    id: number;
    name: string;
    tenant: string;
}

const personLabel = (person: Person) => (person.email ? `${person.username} (${person.email})` : person.username);

export const DepartmentUsers: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const { t } = useI18n();
    const role = useAuth((s) => s.user?.role);
    const [department, setDepartment] = useState<Department | null>(null);
    const [members, setMembers] = useState<Person[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [removingId, setRemovingId] = useState<number | null>(null);

    const [assignOpen, setAssignOpen] = useState(false);
    const [assigning, setAssigning] = useState(false);
    const [assignError, setAssignError] = useState<FormErrorContent | null>(null);
    const [selected, setSelected] = useState<Person | null>(null);
    const [searchText, setSearchText] = useState('');
    const [debouncedSearch] = useDebouncedValue(searchText, 300);
    const [found, setFound] = useState<Person[]>([]);
    const [searching, setSearching] = useState(false);
    // An answer belongs to the opening of the window it was asked from.
    const openingRef = useRef(0);
    // Only the newest read of the members is shown.
    const readRef = useRef(0);

    // The rule of the server (DepartmentAccessPermission): it goes by the role of the account.
    const canChange = role === 'GLOBAL_OWNER' || role === 'TENANT_ADMIN';

    const load = useCallback(async () => {
        const read = ++readRef.current;
        try {
            const [dept, people] = await Promise.all([
                apiClient.get(`/users/departments/${id}/`),
                apiClient.get(`/users/departments/${id}/users/`),
            ]);
            if (readRef.current !== read) return;
            setDepartment(dept.data);
            setMembers(people.data);
            setLoadError(null);
        } catch (err) {
            if (readRef.current !== read) return;
            setLoadError(formatFormError(err, useI18n.getState().t.departments.loadFailed));
        } finally {
            if (readRef.current === read) setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        openingRef.current += 1;
        setDepartment(null);
        setMembers([]);
        setAssignOpen(false);
        setLoading(true);
        load();
        return () => { readRef.current += 1; };
    }, [load]);

    // A chosen person puts the label into the field; that is not a new question.
    const query = selected && debouncedSearch === personLabel(selected) ? '' : debouncedSearch.trim();
    const tenantId = department?.tenant;
    useEffect(() => {
        if (!assignOpen || !tenantId) return;
        let stale = false;
        setSearching(true);
        AdminApi.getUsers({ search: query || undefined, tenant_id: tenantId, page_size: 50, sort: 'username', order: 'asc' })
            .then((page) => { if (!stale) setFound(page.results); })
            .catch((err) => {
                if (stale) return;
                const texts = useI18n.getState().t.departments;
                setFound([]);
                setAssignError({ title: texts.searchFailed, text: formatFormError(err, texts.searchFailed) });
            })
            .finally(() => { if (!stale) setSearching(false); });
        return () => { stale = true; };
    }, [assignOpen, tenantId, query]);

    const options = useMemo(() => {
        const memberIds = new Set(members.map((m) => m.id));
        const people = found.filter((p) => !memberIds.has(p.id));
        if (selected && !people.some((p) => p.id === selected.id)) people.unshift(selected);
        return people;
    }, [found, members, selected]);

    const openAssign = () => {
        openingRef.current += 1;
        setSelected(null);
        setSearchText('');
        setFound([]);
        setAssignError(null);
        setAssigning(false);
        setAssignOpen(true);
    };

    const closeAssign = () => {
        openingRef.current += 1;
        setAssignOpen(false);
    };

    const handleAssign = async () => {
        if (!selected || !department) return;
        const opening = openingRef.current;
        const person = selected;
        setAssignError(null);
        setAssigning(true);
        try {
            await apiClient.post(`/users/departments/${department.id}/assign/`, { user_id: person.id });
            notifications.show({
                title: t.departments.personAdded,
                message: `${person.username} → ${department.name}`,
                color: 'green',
            });
            if (openingRef.current === opening) closeAssign();
            load();
        } catch (err) {
            if (openingRef.current === opening) {
                setAssignError({ title: t.departments.assignFailed, text: formatFormError(err, t.departments.assignFailed) });
            } else {
                showFormError(t.departments.assignFailed, err, t.departments.assignFailed);
            }
        } finally {
            if (openingRef.current === opening) setAssigning(false);
        }
    };

    const handleRemove = async (person: Person) => {
        if (!confirm(t.departments.removeConfirm.replace('{user}', person.username))) return;
        setRemovingId(person.id);
        try {
            await apiClient.post(`/users/departments/${id}/remove/`, { user_id: person.id });
            load();
        } catch (err) {
            showFormError(t.departments.removeFailed, err, t.departments.removeFailed);
        } finally {
            setRemovingId(null);
        }
    };

    if (loading) {
        return (
            <Box p="md">
                <Skeleton height={32} width={240} mb="md" radius="md" />
                <Stack gap="sm">
                    {[...Array(6)].map((_, i) => <Skeleton key={i} height={44} radius="md" />)}
                </Stack>
            </Box>
        );
    }

    return (
        <Box p="md">
            <Anchor component={Link} to="../departments" size="sm">{t.departments.backToList}</Anchor>
            {loadError && (
                <Alert role="alert" color="red" title={t.departments.loadFailed} my="md">
                    <Stack gap="sm" align="flex-start">
                        <Text size="sm" style={{ whiteSpace: 'pre-line' }}>{loadError}</Text>
                        <Button variant="default" size="xs" onClick={load}>{t.common.refresh}</Button>
                    </Stack>
                </Alert>
            )}
            {department && (
                <>
                    <Group justify="space-between" my="md">
                        <Title order={2}>{department.name}: {t.departments.people}</Title>
                        {canChange && (
                            <Button leftSection={<IconUserPlus size={16} />} onClick={openAssign}>
                                {t.departments.addPerson}
                            </Button>
                        )}
                    </Group>

                    <Paper withBorder>
                        <Table.ScrollContainer minWidth={560} type="native">
                            <Table>
                                <Table.Thead>
                                    <Table.Tr>
                                        <Table.Th>{t.departments.person}</Table.Th>
                                        <Table.Th>{t.departments.email}</Table.Th>
                                        <Table.Th>{t.departments.role}</Table.Th>
                                        {canChange && <Table.Th>{t.departments.actions}</Table.Th>}
                                    </Table.Tr>
                                </Table.Thead>
                                <Table.Tbody>
                                    {members.map((person) => (
                                        <Table.Tr key={person.id}>
                                            <Table.Td>{person.username}</Table.Td>
                                            <Table.Td>{person.email}</Table.Td>
                                            <Table.Td>
                                                <Badge variant="default">{t.roles[person.role as keyof typeof t.roles] ?? person.role}</Badge>
                                            </Table.Td>
                                            {canChange && (
                                                <Table.Td>
                                                    <Button
                                                        variant="default"
                                                        size="xs"
                                                        leftSection={<IconUserMinus size={14} />}
                                                        aria-label={`${t.departments.remove} ${person.username}`}
                                                        loading={removingId === person.id}
                                                        onClick={() => handleRemove(person)}
                                                    >
                                                        {t.departments.remove}
                                                    </Button>
                                                </Table.Td>
                                            )}
                                        </Table.Tr>
                                    ))}
                                </Table.Tbody>
                            </Table>
                        </Table.ScrollContainer>
                        {members.length === 0 && <Text p="md">{t.departments.empty}</Text>}
                    </Paper>
                </>
            )}

            <Modal
                opened={assignOpen}
                onClose={closeAssign}
                title={t.departments.addPerson}
                closeButtonProps={{ 'aria-label': t.common.close }}
            >
                <Stack>
                    <Select
                        label={t.departments.person}
                        description={t.departments.searchHint}
                        placeholder={t.common.search}
                        searchable
                        // The server searches; the list shows its answer as it is.
                        filter={({ options: all }) => all}
                        data={options.map((p) => ({ value: String(p.id), label: personLabel(p) }))}
                        value={selected ? String(selected.id) : null}
                        onChange={(value) => setSelected(options.find((p) => String(p.id) === value) ?? null)}
                        searchValue={searchText}
                        onSearchChange={setSearchText}
                        nothingFoundMessage={searching ? t.common.loading : t.departments.nobodyFound}
                    />
                    <FormError error={assignError} />
                    <Button onClick={handleAssign} disabled={!selected} loading={assigning}>{t.departments.addPerson}</Button>
                </Stack>
            </Modal>
        </Box>
    );
};
