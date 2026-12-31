import { getAppStorage } from '../bootstrap/storage';
import { accountStorage, type PersonalKey } from './accountKeys';
import { getActiveGpsOwner } from './gpsOwner';

const WEIGHT_KEY = 'rider_weight_kg';
const MAX_HR_KEY = 'rider_max_hr';
const HAPTICS_KEY = 'haptics_enabled';
const VOICE_CUES_KEY = 'voice_cues_enabled';
const GPX_WARNING_KEY = 'gpx_warning_seen';

const DEFAULTS = {
  weightKg: 72,
  maxHr: 192,
  haptics: true,
  voiceCues: false,
};

/** A number of the signed-in account (#471); the default without one. */
function readOwn(key: PersonalKey, fallback: number): number {
  const raw = accountStorage(getAppStorage(), getActiveGpsOwner()).getString(key);
  const n = raw ? Number(raw) : fallback;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const RiderPreferencesService = {
  getWeightKg(): number {
    return readOwn(WEIGHT_KEY, DEFAULTS.weightKg);
  },

  /** `owner`: the account the screen showed the weight of. */
  setWeightKg(kg: number, owner: number | null): void {
    const value = String(Math.max(30, Math.min(200, Math.round(kg))));
    accountStorage(getAppStorage(), owner).set(WEIGHT_KEY, value);
  },

  getMaxHr(): number {
    return readOwn(MAX_HR_KEY, DEFAULTS.maxHr);
  },

  setMaxHr(bpm: number, owner: number | null): void {
    const value = String(Math.max(100, Math.min(230, Math.round(bpm))));
    accountStorage(getAppStorage(), owner).set(MAX_HR_KEY, value);
  },

  isHapticsEnabled(): boolean {
    const raw = getAppStorage().getString(HAPTICS_KEY);
    if (raw === undefined) return DEFAULTS.haptics;
    return raw !== 'false';
  },

  setHapticsEnabled(enabled: boolean): void {
    getAppStorage().set(HAPTICS_KEY, enabled ? 'true' : 'false');
  },

  /** The signed-in account has read what a GPX file shows; every account reads it once. */
  isGpxWarningSeen(): boolean {
    const owner = getActiveGpsOwner();
    return owner != null && getAppStorage().getString(`${GPX_WARNING_KEY}:${owner}`) === 'true';
  },

  setGpxWarningSeen(): void {
    const owner = getActiveGpsOwner();
    if (owner != null) getAppStorage().set(`${GPX_WARNING_KEY}:${owner}`, 'true');
  },

  isVoiceCuesEnabled(): boolean {
    const raw = getAppStorage().getString(VOICE_CUES_KEY);
    if (raw === undefined) return DEFAULTS.voiceCues;
    return raw !== 'false';
  },

  setVoiceCuesEnabled(enabled: boolean): void {
    getAppStorage().set(VOICE_CUES_KEY, enabled ? 'true' : 'false');
  },
};
