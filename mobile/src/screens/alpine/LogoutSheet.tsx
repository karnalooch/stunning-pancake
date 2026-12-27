import React, { useRef } from 'react';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { ConfirmSheet } from '../../presentation/alpine/ConfirmSheet';
import { getActiveGpsOwner } from '../../services/gpsOwner';
import { countRidesWaitingToBeSent, getOpenRideId } from '../../services/GpsSyncManager';

/** What the rider should know before signing out: a ride not ended yet, or how many wait to be sent. */
export type LogoutWarning = 'openRide' | { unsent: number } | null;

/**
 * Only reads the store. A ride being recorded or paused goes first: ending it comes before sending.
 * Null when there is nothing to say, also because the store cannot be read: the window then says
 * nothing about rides.
 */
export function readLogoutWarning(): LogoutWarning {
  try {
    const owner = getActiveGpsOwner();
    if (owner == null) return null;
    if (getOpenRideId() != null) return 'openRide';
    const unsent = countRidesWaitingToBeSent(owner);
    return unsent ? { unsent } : null;
  } catch {
    return null;
  }
}

/** Asks before signing out, with the warning read when the window was opened. */
export function LogoutSheet({
  warning,
  onClose,
  onLogout,
}: {
  warning: LogoutWarning;
  onClose: () => void;
  onLogout: () => void;
}) {
  const { t } = useI18n();
  const copy = t.logoutConfirm;
  // The first answer counts: a second touch may come before the window is gone.
  const answered = useRef(false);
  const answer = (then?: () => void) => () => {
    if (answered.current) return;
    answered.current = true;
    onClose();
    then?.();
  };
  const cancel = answer();
  const [title, body] =
    warning === 'openRide'
      ? [copy.openRideTitle, copy.openRideBody]
      : warning
        ? [copy.unsentTitle, copy.unsentBody.replace('{n}', String(warning.unsent))]
        : [copy.title, copy.body];
  return (
    <ConfirmSheet testID="logout-sheet" title={title} body={body} onClose={cancel}>
      <AlpineButton testID="logout-cancel" tone="secondary" arrow={false} label={copy.cancel} onPress={cancel} />
      <AlpineButton
        testID="logout-confirm"
        tone="secondary"
        arrow={false}
        label={warning ? copy.confirmAnyway : copy.confirm}
        onPress={answer(onLogout)}
      />
    </ConfirmSheet>
  );
}
