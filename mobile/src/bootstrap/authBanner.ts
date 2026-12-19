import { AuthAppError, isTemporaryNetworkError } from '../services/appError';
import type { RideEdgeMessage } from '../services/apiRetry';

/** Why a sign-in failed, when a screen can say something more useful than the server's text. */
export type AuthFailureReason = 'refused' | 'offline';

export type AuthBanner = RideEdgeMessage & { reason?: AuthFailureReason };

/** `refused`: wrong credentials (401). `offline`: no answer from the server at all. */
export function authFailureReason(error: unknown): AuthFailureReason | undefined {
  if (error instanceof AuthAppError) return 'refused';
  if (isTemporaryNetworkError(error) && typeof error.context?.status !== 'number') return 'offline';
  return undefined;
}
