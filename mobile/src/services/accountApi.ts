import { API_PATHS_FULL } from '@4velo/api-client';
import { api } from './apiClient';
import { NetworkAppError } from './appError';

/** `weak`: the new password was not accepted; `refused`: the present password or the code. */
export type PasswordAnswer = 'done' | 'weak' | 'refused';

type PasswordBody = { ok?: boolean; details?: { new_password?: unknown } } | undefined;

/** A refusal is an answer here: as an error it would lose what was wrong. */
const refusalIsAnswer = {
  validateStatus: (status: number) => (status >= 200 && status < 300) || status === 400,
};

function passwordAnswer(status: number, body: PasswordBody): PasswordAnswer {
  if (status === 400) return body?.details?.new_password ? 'weak' : 'refused';
  // 200 without our answer is not the server talking (captive portal, proxy).
  if (body?.ok !== true) throw new NetworkAppError('No answer of the server');
  return 'done';
}

type DeletionBody = { requested_at?: string | null } | undefined;

/** When the standing request was made, or null. */
function deletionAnswer({ data }: { data: DeletionBody }): string | null {
  // Anything else must not look like "no request".
  if (data?.requested_at === undefined) throw new NetworkAppError('No answer of the server');
  return data.requested_at;
}

export const AccountService = {
  /** A person deletes the account by hand; until then the request can be withdrawn. */
  getDeletionRequest: () => api.get<DeletionBody>(API_PATHS_FULL.usersDeletionRequest).then(deletionAnswer),
  requestDeletion: () => api.post<DeletionBody>(API_PATHS_FULL.usersDeletionRequest).then(deletionAnswer),
  withdrawDeletion: () => api.delete<DeletionBody>(API_PATHS_FULL.usersDeletionRequest).then(deletionAnswer),

  /** Ends every session of the account, this one too: sign in again (passwordChange.ts). */
  changePassword: (oldPassword: string, newPassword: string) =>
    api
      .post<PasswordBody>(
        API_PATHS_FULL.usersPasswordChange,
        { old_password: oldPassword, new_password: newPassword },
        refusalIsAnswer,
      )
      .then((r) => passwordAnswer(r.status, r.data)),

  /** False: this server sends no messages, so no code will come. */
  requestPasswordReset: (email: string) =>
    api
      .post<{ email_enabled?: boolean } | undefined>(API_PATHS_FULL.usersPasswordReset, { email })
      .then((r) => r.data?.email_enabled !== false),

  confirmPasswordReset: (code: string, newPassword: string) =>
    api
      .post<PasswordBody>(
        API_PATHS_FULL.usersPasswordResetConfirm,
        { token: code, new_password: newPassword },
        refusalIsAnswer,
      )
      .then((r) => passwordAnswer(r.status, r.data)),
};
