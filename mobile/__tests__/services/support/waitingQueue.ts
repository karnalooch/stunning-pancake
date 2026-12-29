/* eslint-env jest */
/**
 * RideDeliveries.kt as JS sees it (#973): Android keeps each delivery before JS gets it. The real one
 * is tested by rideSavingAndroid.test.ts. One that JS is done with stays for a minute there; here it
 * stays for good, so whatever JS takes twice is seen. Outlives a restart of JS and of the process.
 */
import { world } from './gpsWorld';

type Location = { coords: Record<string, number | null>; timestamp: number };
type Kept = { of: string; number: number; cameMs: number; cameWallMs: number; locations: Location[]; taken: number };

export const queue = {
  kept: [] as Kept[],
  number: 1_000,
  /** The stretch that Android watches, by itself also without JS; null: no ride. */
  watched: null as string | null,
  saved: [] as number[],
  /** The queue is full, or its disk. */
  refuses: false,
  /** The Keystore does not answer now. */
  unreadable: false,
};

export function resetQueue(): void {
  Object.assign(queue, { kept: [], number: 1_000, watched: null, saved: [], refuses: false, unreadable: false });
}

const find = (of: string, number: number) => queue.kept.find((k) => k.of === of && k.number === number);

const native = {
  watchSaving: (leg: string, ride: string) => {
    queue.watched = `${ride}|${leg}`;
  },
  clear: () => {
    queue.watched = null;
  },
  update: () => undefined,
  elapsedRealtimeMs: () => performance.now(),
  deliverySaved: (_leg: string, number: number) => {
    queue.saved.push(number);
  },
  takeDelivery: (ride: string, leg: string, after: number, before: number) => {
    const of = `${ride}|${leg}`;
    const next = queue.kept
      .filter((k) => k.of === of && k.number > after && k.number < before)
      .sort((a, b) => a.number - b.number)[0];
    if (!next) return null;
    if (next.taken < 2 && queue.unreadable) throw new Error('InvalidKeyException');
    if (next.taken >= 2) return { number: next.number, lost: true, cameMs: 0, cameWallMs: 0, locations: [] };
    next.taken += 1;
    return { number: next.number, cameMs: next.cameMs, cameWallMs: next.cameWallMs, locations: next.locations };
  },
  putBackDelivery: (ride: string, leg: string, number: number) => {
    const kept = find(`${ride}|${leg}`, number);
    if (kept) kept.taken -= 1;
  },
};

export const expoWithQueue = () => ({
  requireOptionalNativeModule: (name: string) => (name === 'RideNotification' ? native : null),
  isRunningInExpoGo: () => false,
});

/** Positions come. `dead`: no JS gets them. */
export async function come(locations: Location[], dead = false): Promise<void> {
  queue.number += 1;
  const { number } = queue;
  const kept = queue.watched !== null && !queue.refuses;
  if (queue.watched !== null) {
    // Of one that is not accepted only the number stays.
    queue.kept.push({ of: queue.watched, number, cameMs: performance.now(), cameWallMs: Date.now(), locations, taken: kept ? 0 : 2 });
  }
  const came = { cameMs: performance.now(), cameWallMs: Date.now() };
  if (!dead) await world().taskHandler!({ data: { locations, delivery: number, ...came, ...(kept && { kept }) } });
}

/**
 * Positions come, and Android has not written them within its limit: it does not know yet whether it
 * will keep them. `write`: now it has; `refuse`: only the number stays; `tell`: JS gets them.
 */
export function comeLate(locations: Location[]) {
  queue.number += 1;
  const { number, watched: of } = queue;
  const came = { cameMs: performance.now(), cameWallMs: Date.now() };
  const keep = (taken: number) => void queue.kept.push({ of: of!, number, ...came, locations, taken });
  return {
    number,
    write: () => keep(0),
    refuse: () => keep(2),
    tell: () => world().taskHandler!({ data: { locations, delivery: number, ...came, late: true } }),
  };
}
