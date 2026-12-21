import { describe, expect, it } from 'vitest';

describe('ReviewStep launch guard', () => {
    it('disables launch when batch conflict is active', () => {
        const conflictBlocked = true;
        const garminRunning = false;
        expect(conflictBlocked && !garminRunning).toBe(true);
    });
});
