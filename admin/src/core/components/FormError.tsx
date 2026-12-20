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
 * focus, so it comes into view and the arrow keys go through it.
 */
export function FormError({ error }: { error: FormErrorContent | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) ref.current?.focus();
  }, [error]);

  if (!error) return null;
  return (
    <Alert
      ref={ref}
      role="alert"
      tabIndex={-1}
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
