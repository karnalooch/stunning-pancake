import { describe, expect, it } from 'vitest';

// Guard (#706, #954): no Garmin password login, upload, temporary mailbox, connector route or promise of an import.
const sources = import.meta.glob(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}'], {
    query: '?raw',
    import: 'default',
    eager: true,
}) as Record<string, string>;

const FORBIDDEN = /mail\.tm|mailtm|garmin-generate-emails|generateGarminEmails|garmin_password|Garmin Connect (accounts|credentials)|wearables\/(garmin|sync)|Garmin (import|OAuth)|Import z Garmin/i;

describe('removed Garmin access paths', () => {
    it('are not referenced by the panel', () => {
        expect(Object.keys(sources).length).toBeGreaterThan(20);
        expect(Object.keys(sources).filter((path) => FORBIDDEN.test(sources[path]))).toEqual([]);
    });

});
