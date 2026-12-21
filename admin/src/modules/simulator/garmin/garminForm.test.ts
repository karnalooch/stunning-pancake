import { describe, expect, it } from 'vitest';
import {
    validateGarminAthletes,
    validateGarminSchedule,
    type GarminFormValues,
} from './garminForm';
import { DEFAULT_GARMIN_SCHEDULE } from '../api/types';

function baseValues(overrides: Partial<GarminFormValues> = {}): GarminFormValues {
    return {
        userCount: 2,
        names: [
            { first: 'A', last: 'B', display: 'A B' },
            { first: 'C', last: 'D', display: 'C D' },
        ],
        schedule: { ...DEFAULT_GARMIN_SCHEDULE },
        ...overrides,
    };
}

describe('garminForm validation', () => {
    it('accepts athletes without any account and rejects a count out of range', () => {
        expect(validateGarminAthletes(baseValues())).toEqual({});
        expect(validateGarminAthletes(baseValues({ userCount: 51 })).userCount).toBeTruthy();
    });

    it('rejects speed_min >= speed_max', () => {
        const errors = validateGarminSchedule(
            baseValues({ schedule: { ...DEFAULT_GARMIN_SCHEDULE, speed_min: 35, speed_max: 30 } }),
        );
        expect(errors['schedule.speed_max']).toBeTruthy();
    });
});
