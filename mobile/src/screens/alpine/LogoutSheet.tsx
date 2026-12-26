import React, { useRef } from 'react';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { ConfirmSheet } from '../../presentation/alpine/ConfirmSheet';
import { getActiveGpsOwner } from '../../services/gpsOwner';
import { countRidesWaitingToBeSent } from '../../services/GpsSyncManager';

/** Stopped rides of this account that the server does not have yet; null when it cannot be read. */
export function readUnsentRides(): number | null {
  try {
    const owner = getActiveGpsOwner();
    return owner == null ? null : countRidesWaitingToBeSent(owner);
  } catch {
    return null;
  }
}

/**
 * Asks before signing out. `unsent` is the number read when the window was opened; when it is
 * not known (null) nothing is said about rides, and signing out is still possible.
 */
export function LogoutSheet({
  unsent,
  onClose,
  onLogout,
}: {
  unsent: number | null;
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
  return (
    <ConfirmSheet
      testID="logout-sheet"
      title={unsent ? copy.unsentTitle : copy.title}
      body={unsent ? copy.unsentBody.replace('{n}', String(unsent)) : copy.body}
      onClose={cancel}
    >
      <AlpineButton testID="logout-cancel" tone="secondary" arrow={false} label={copy.cancel} onPress={cancel} />
      <AlpineButton
        testID="logout-confirm"
        tone="secondary"
        arrow={false}
        label={unsent ? copy.unsentConfirm : copy.confirm}
        onPress={answer(onLogout)}
      />
    </ConfirmSheet>
  );
}
