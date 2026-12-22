import { Alert } from '@mantine/core';
import { useEffect, useRef } from 'react';

export interface FormErrorContent {
  title: string;
  /** Reasons, one on a line. */
  text: string;
}

/**
 * Why a form was refused, inside its own window: an open window blocks scrolling and the
 * keyboard outside it. A long text scrolls together with the window. The message takes the
 * focus, so the arrow keys go through it, and comes into view whole when it fits; its outline
 * shows the focus in every browser (globals.css).
 */
export function FormError({ error }: { error: FormErrorContent | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!error || !ref.current) return;
    ref.current.focus({ preventScroll: true });
    ref.current.scrollIntoView?.({ block: 'nearest' });
  }, [error]);

  if (!error) return null;
  return (
    <Alert
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="form-error"
      color="red"
      title={error.title}
      styles={{
        title: { color: 'var(--mantine-color-text)' },
        message: {
          color: 'var(--mantine-color-text)',
          whiteSpace: 'pre-line',
          overflowWrap: 'anywhere',
        },
      }}
    >
      {error.text}
    </Alert>
  );
}
