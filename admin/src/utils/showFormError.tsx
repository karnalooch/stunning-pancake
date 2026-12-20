import { Box } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { formatFormError } from '../api/apiErrors';
import { useI18n } from '../i18n/useI18n';

/**
 * A red notification with the reasons of a refusal, each on its own line, for an action
 * outside a window; a form in a window shows them itself (FormError). It stays until closed.
 * Mantine cuts a notification at 200 px, so a long text scrolls below the title instead.
 */
export function showFormError(title: string, err: unknown, fallback: string): void {
  notifications.show({
    title,
    message: (
      <Box
        role="group"
        aria-label={title}
        tabIndex={0}
        style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere', maxHeight: 120, overflowY: 'auto' }}
      >
        {formatFormError(err, fallback)}
      </Box>
    ),
    color: 'red',
    autoClose: false,
    closeButtonProps: { 'aria-label': useI18n.getState().t.common.close },
  });
}
