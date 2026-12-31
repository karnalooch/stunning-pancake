import { getAppStorage, ONBOARDING_KEY, onboardingKeyForUser, type AppStorage } from '../bootstrap/storage';
import { getActiveGpsOwner } from './gpsOwner';

/**
 * What belongs to a person, not to the phone. Each was once one entry for the whole phone
 * (progress until #515, the rest until #471); now there is one per account, under this name and
 * the account's id. Settings of the phone (language, look, vibrations, voice, maps) are not here.
 */
const PROGRESS_KEYS = ['game_progression_v1', 'daily_quests_v1'] as const;
const PERSONAL_KEYS = [
  ...PROGRESS_KEYS,
  'rider_weight_kg',
  'rider_max_hr',
  'ride_screen_layout',
  'ride_screen_layout_previous',
  'ride_data_field_layouts',
] as const;
export type PersonalKey = (typeof PERSONAL_KEYS)[number];

/** Where the signed-in account keeps `key`; null when nobody is signed in. Stays after sign-out. */
export function keyOfAccount(key: PersonalKey): string | null {
  const owner = getActiveGpsOwner();
  return owner == null ? null : `${key}_${owner}`;
}

export interface PersonalStorage {
  getString(key: PersonalKey): string | undefined;
  set(key: PersonalKey, value: string): void;
}

/**
 * What `owner` has in `storage`, for a screen that read it for that account. When the account is
 * not known, or another one is signed in by now, it reads as empty and a write is dropped: a
 * screen left open must not save one person's values as another's.
 */
export function accountStorage(storage: Pick<AppStorage, 'getString' | 'set'>, owner: number | null): PersonalStorage {
  const own = (key: PersonalKey) => (owner === getActiveGpsOwner() ? keyOfAccount(key) : null);
  return {
    getString: (key) => {
      const name = own(key);
      return name === null ? undefined : storage.getString(name);
    },
    set: (key, value) => {
      const name = own(key);
      if (name !== null) storage.set(name, value);
    },
  };
}

/**
 * Keeps `value` where no account reads it: `<key>_unassigned`, then `_unassigned_2` and so on.
 * What is there already is never replaced, and the same value is kept once. False: not stored.
 */
function putAside(storage: AppStorage, key: PersonalKey, value: string): boolean {
  for (let n = 1; ; n += 1) {
    const name = `${key}_unassigned${n === 1 ? '' : `_${n}`}`;
    const kept = storage.getString(name);
    if (kept === undefined) storage.set(name, value);
    if (kept === undefined || kept === value) return storage.getString(name) === value;
  }
}

/** Progress only (#515): the one account that finished onboarding, null when there are more or none. */
function onlyOnboardedAccount(storage: AppStorage): string | null {
  const prefix = onboardingKeyForUser('');
  const accounts = storage.getAllKeys().filter((key) => key.startsWith(prefix));
  return accounts.length === 1 && storage.getString(ONBOARDING_KEY) === undefined
    ? accounts[0]!.slice(prefix.length)
    : null;
}

/**
 * At launch, before anyone new can sign in: clears the names shared by the whole phone, which an
 * older version left, also one that came back for a while. Whose a weight, a heart rate or a
 * layout is cannot be known, so it is always put aside, shown to no account, and the rider sets
 * it again (#471). Progress keeps the rule of #515. No value is lost: a shared name goes only
 * after its value was read back from the new place, so a launch cut short is finished by the next.
 */
export function settleSharedData(): void {
  const storage = getAppStorage();
  for (const key of PERSONAL_KEYS) {
    const value = storage.getString(key);
    if (value === undefined) continue;
    const owner = PROGRESS_KEYS.some((one) => one === key) ? onlyOnboardedAccount(storage) : null;
    if (owner !== null && storage.getString(`${key}_${owner}`) === undefined) storage.set(`${key}_${owner}`, value);
    const given = owner !== null && storage.getString(`${key}_${owner}`) === value;
    if (given || putAside(storage, key, value)) storage.delete(key);
  }
}
