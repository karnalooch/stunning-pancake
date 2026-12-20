import { notifications } from '@mantine/notifications';
import { formatFormError } from '../api/apiErrors';

/**
 * A red notification with the reasons of a refusal, each on its own line. Mantine cuts a
 * notification at 200 px, so a long text scrolls below the title instead.
 */
export function showFormError(title: string, err: unknown, fallback: string): void {
  notifications.show({
    title,
    message: formatFormError(err, fallback),
    color: 'red',
    styles: {
      description: {
        whiteSpace: 'pre-line',
        overflowWrap: 'anywhere',
        maxHeight: 120,
        overflowY: 'auto',
      },
    },
  });
}
