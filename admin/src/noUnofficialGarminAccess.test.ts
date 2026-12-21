import { describe, expect, it } from 'vitest';

// Guard (#706): no Garmin password login, no upload to Garmin, no temporary mailboxes.
const sources = import.meta.glob(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}'], {
    query: '?raw',
    import: 'default',
    eager: true,
}) as Record<string, string>;

const FORBIDDEN = /mail\.tm|mailtm|garmin-generate-emails|generateGarminEmails|garmin_password|Garmin Connect (accounts|credentials)/i;

describe('removed Garmin access paths', () => {
    it('are not referenced by the panel', () => {
        expect(Object.keys(sources).length).toBeGreaterThan(20);
        expect(Object.keys(sources).filter((path) => FORBIDDEN.test(sources[path]))).toEqual([]);
    });

});
