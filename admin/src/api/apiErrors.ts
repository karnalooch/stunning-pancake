/** Map axios / API error payloads to a user-visible message. */
export function formatApiError(err: unknown, fallback = 'Request failed'): string {
  if (!err || typeof err !== 'object') {
    return fallback;
  }
  const ax = err as {
    message?: string;
    response?: {
      data?: {
        error?: unknown;
        detail?: unknown;
        message?: unknown;
        hint?: unknown;
        code?: unknown;
      };
    };
  };
  const data = ax.response?.data;
  const pick = (v: unknown): string | null => {
    if (v == null || v === '' || v === 'None' || v === 'null') return null;
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) return v.map(String).join('; ');
    if (typeof v === 'object' && v !== null) {
      try {
        return JSON.stringify(v);
      } catch {
        return String(v);
      }
    }
    return String(v);
  };
  return (
    pick(data?.error)
    || pick(data?.detail)
    || pick(data?.message)
    || pick(data?.hint)
    || (data?.code ? `Error (${String(data.code)})` : null)
    || pick(ax.message)
    || fallback
  );
}

/** Every text in a validation answer, each with the name of its field: `{email: ['…']}`. */
function reasons(value: unknown): string[] {
  if (typeof value === 'string') return value ? [value] : [];
  if (Array.isArray(value)) return value.flatMap(reasons);
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([field, inner]) =>
    reasons(inner).map((text) => (field === 'non_field_errors' ? text : `${field}: ${text}`)),
  );
}

/**
 * Why the server refused a form, always as text. The reasons are in `details`, or at the
 * top level under the names of the fields; other answers go to `formatApiError`.
 */
export function formatFormError(err: unknown, fallback: string): string {
  const data = (err as { response?: { data?: unknown } } | null)?.response?.data;
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const { details, error, detail, message } = data as Record<string, unknown>;
    const found = reasons(details ?? (error || detail || message ? null : data));
    if (found.length) return found.join('\n');
  } else if (Array.isArray(data)) {
    const found = reasons(data);
    if (found.length) return found.join('\n');
  }
  return formatApiError(err, fallback);
}

/** True when wipe/sim status error field is absent or a Redis "None" sentinel. */
export function isAbsentError(error: unknown): boolean {
  return error == null || error === '' || error === 'None' || error === 'null';
}
