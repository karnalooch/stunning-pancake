/** Event section of the tab "Klub" (KLUB-01, #713): join, ranking, leave, and what goes wrong. */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
let mockFocus: () => void = () => undefined;
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect: () => void) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(() => {
      mockFocus = effect;
      effect();
    }, [effect]);
  },
}));
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: jest.fn() } }));
const mockHub = jest.fn();
const mockJoin = jest.fn();
const mockLeave = jest.fn();
jest.mock('../../src/services/api', () => ({
  ActivityService: { getCityHubSummary: () => mockHub() },
  EventService: { join: (id: number) => mockJoin(id), leave: (id: number) => mockLeave(id) },
}));

import { useI18n } from '../../src/i18n/useI18n';
import { ClubEvent } from '../../src/screens/alpine/ClubEvent';
import { NetworkAppError } from '../../src/services/appError';

// An example event; the real name and dates come from the owner.
const EVENT = { id: 7, title: 'Zimowe kilometry', start_date: '2027-01-04T12:00:00Z', end_date: '2027-02-28T12:00:00Z' };
const row = (rank: number, username: string, km: number, rides: number, me = false) => ({
  rank,
  user_id: String(rank),
  username,
  score_km: km,
  points: km * 100,
  is_me: me,
  activity_count: rides,
});
const hub = (extra: Record<string, unknown> = {}) => ({
  active_event: EVENT,
  participating: false,
  leaderboard: [],
  my_rank: { rank: null, score_km: 0, scope: 'event', entity_id: '7' },
  ...extra,
});
const JOINED = hub({
  participating: true,
  leaderboard: [row(1, 'kasia', 214.2, 14), row(2, 'ola', 41, 3, true), row(3, 'tadek', 9, 1)],
  my_rank: { rank: 2, score_km: 41, scope: 'event', entity_id: '7' },
});
const failure = (status?: number, retryAfterMs = 0) => new NetworkAppError('no', { status, retryAfterMs });

let tree: TestRenderer.ReactTestRenderer | undefined;
const text = () =>
  tree!.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join('')).join('|');
const found = (testID: string) => tree!.root.findAllByProps({ testID });
const button = (testID: string) => found(testID).find((n) => n.props.onPress)!;
const press = (testID: string) =>
  act(async () => {
    await button(testID).props.onPress();
  });
async function open(summary: unknown = hub()) {
  if (summary instanceof Error) mockHub.mockRejectedValue(summary);
  else mockHub.mockResolvedValue(summary);
  await act(async () => {
    tree = TestRenderer.create(<ClubEvent />);
  });
  return text();
}

beforeEach(() => {
  jest.clearAllMocks();
  mockJoin.mockResolvedValue({});
  mockLeave.mockResolvedValue('');
  act(() => useI18n.getState().setLocale('pl'));
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = undefined;
  jest.useRealTimers();
});

test('before joining: the card and no ranking, whatever the server sends', async () => {
  const shown = await open(hub({ leaderboard: [row(1, 'kasia', 214, 14)] }));
  expect(shown).toContain(
    'Wydarzenie|Zimowe kilometry|4 stycznia – 28 lutego|Liczą się kilometry z jazd rozpoczętych po dołączeniu.|Ranking testowy, bez nagród|Zobacz i dołącz',
  );
  expect(shown).not.toContain('kasia');
  expect(mockJoin).not.toHaveBeenCalled();
});

test('the consent says who sees what; looking does not join', async () => {
  await open();
  await press('club-event-open');
  for (const part of ['Dołączyć do wydarzenia?', 'liczba jazd', 'i bez dołączania', 'rozpoczęte po dołączeniu']) {
    expect(text()).toContain(part);
  }
  await press('club-privacy-open');
  for (const part of ['Prywatność w wydarzeniu', 'art. 6 ust. 1 lit. b RODO', 'Prezesa UODO']) {
    expect(text()).toContain(part);
  }
  expect(text()).not.toMatch(/[\[\]]|usunąć błędną jazdę|30 dni/);
  expect(found('club-join')).toEqual([]);
  expect(mockJoin).not.toHaveBeenCalled();
});

test('"Nie teraz" closes without a request', async () => {
  await open();
  await press('club-event-open');
  await press('club-not-now');
  expect(found('club-consent')).toEqual([]);
  expect(mockJoin).not.toHaveBeenCalled();
});

test('a double touch joins once, then the ranking with the own row', async () => {
  await open();
  await press('club-event-open');
  mockHub.mockResolvedValue(JOINED);
  await act(async () => {
    const join = button('club-join').props.onPress;
    join();
    join();
  });
  expect(mockJoin).toHaveBeenCalledTimes(1);
  expect(mockJoin).toHaveBeenCalledWith(7);
  expect(found('club-consent')).toEqual([]);
  expect(text()).toContain('Bierzesz udział.');
  expect(text()).toContain('1.|kasia|14 jazd|214 km|2.|ola|Ty|3 jazdy|41 km|3.|tadek|1 jazda|9 km|Wypisz się');
  const me = found('club-rank-me').find((n) => n.props.accessibilityLabel)!;
  expect(me.props.accessibilityLabel).toBe('Miejsce 2, ola, to Ty, 3 jazdy, 41 km');
});

test('an older server without the field: a place in the event ranking means taking part', async () => {
  const { participating: _omitted, ...old } = JOINED;
  expect(await open(old)).toContain('Bierzesz udział.');
});

test('below the shown rows the own place is added', async () => {
  const shown = await open(
    hub({ participating: true, leaderboard: [row(1, 'kasia', 214, 14)], my_rank: { rank: 12, score_km: 3.2, scope: 'event' } }),
  );
  expect(shown).toContain('12.|Ty|3 km');
});

test('nobody has a result yet', async () => {
  const shown = await open(hub({ participating: true }));
  expect(shown).toContain('Ranking jest jeszcze pusty');
  expect(found('club-event-leave').length).toBeGreaterThan(0);
});

test('leaving asks first, says what goes and what stays, and returns to the card', async () => {
  await open(JOINED);
  await press('club-event-leave');
  expect(text()).toContain('Jazdy, zdobyte odznaki i ranking miasta się nie zmienią.');
  expect(mockLeave).not.toHaveBeenCalled();
  await press('club-leave-stay');
  expect(found('club-leave-sheet')).toEqual([]);

  await press('club-event-leave');
  mockHub.mockResolvedValue(hub());
  await press('club-leave-confirm');
  expect(mockLeave).toHaveBeenCalledWith(7);
  expect(text()).toContain('Zobacz i dołącz');
});

test('a server without /leave/: said so, still taking part', async () => {
  await open(JOINED);
  await press('club-event-leave');
  mockLeave.mockRejectedValue(failure(404));
  await press('club-leave-confirm');
  expect(text()).toContain('Nie można się teraz wypisać. Nadal bierzesz udział.');
});

test('429: waits as long as the server asks', async () => {
  await open();
  await press('club-event-open');
  jest.useFakeTimers();
  mockJoin.mockRejectedValue(failure(429, 30_000));
  await press('club-join');
  expect(text()).toContain('Spróbuj ponownie za 30 s.');
  await press('club-join');
  await press('club-not-now');
  await press('club-event-open');
  await press('club-join');
  expect(mockJoin).toHaveBeenCalledTimes(1);
  act(() => void jest.advanceTimersByTime(30_000));
  await press('club-join');
  expect(mockJoin).toHaveBeenCalledTimes(2);
});

test.each<[number, string]>([
  [400, 'To wydarzenie nie przyjmuje teraz zgłoszeń.'],
  [403, 'Spróbuj jeszcze raz za chwilę.'],
])('joining that is refused (%s) is said and the window stays', async (status, message) => {
  await open();
  await press('club-event-open');
  mockJoin.mockRejectedValue(failure(status));
  await press('club-join');
  expect(text()).toContain(message);
});

const UNKNOWN = 'Nie wiadomo, czy się udało. Sprawdź, gdy wróci sieć.';

test.each([undefined, 500])('joining without a clear answer (%s): the state is read again', async (status) => {
  await open();
  await press('club-event-open');
  mockJoin.mockRejectedValue(failure(status));
  await press('club-join');
  expect(mockHub).toHaveBeenCalledTimes(2);
  expect(text()).toContain(UNKNOWN);
});

test('the answer got lost but the server has joined: the ranking, no window', async () => {
  await open();
  await press('club-event-open');
  mockJoin.mockRejectedValue(failure());
  mockHub.mockResolvedValue(JOINED);
  await press('club-join');
  expect(found('club-consent')).toEqual([]);
  expect(text()).toContain('Bierzesz udział.');
});

test('leaving without a clear answer: said, and the state is read again', async () => {
  await open(JOINED);
  await press('club-event-leave');
  mockLeave.mockRejectedValue(failure(502));
  await press('club-leave-confirm');
  expect(mockHub).toHaveBeenCalledTimes(2);
  expect(text()).toContain(UNKNOWN);
});

test('no network: no remembered ranking, a retry loads again', async () => {
  const shown = await open(failure());
  expect(shown).toContain('Brak sieci|Nie udało się pobrać wydarzenia. Zapis jazdy działa bez sieci.');
  mockHub.mockResolvedValue(JOINED);
  await press('club-event-retry');
  expect(text()).toContain('kasia');
});

test.each<[string, unknown]>([
  ['no event', hub({ active_event: null })],
  ['a server without the address', failure(404)],
])('%s', async (_name, summary) => {
  expect(await open(summary)).toContain('Teraz nie ma wydarzenia|Nowe wydarzenie pojawi się tutaj.');
});

test('no event and an empty list of people: the card of no event', async () => {
  const shown = await open(hub({ active_event: null, leaderboard: [], my_rank: { rank: 3, score_km: 5, scope: 'city' } }));
  expect(shown).toContain('Teraz nie ma wydarzenia');
  expect(found('club-rank')).toEqual([]);
});

test('a server error is not called a missing network', async () => {
  const shown = await open(failure(503));
  expect(shown).toContain('Nie udało się pobrać wydarzenia');
  expect(shown).not.toContain('Brak sieci');
});

test('English', async () => {
  act(() => useI18n.getState().setLocale('en'));
  expect(await open()).toContain('Kilometres of rides started after you join are counted.');
});

test('429 on leaving: waits as long as the server asks', async () => {
  await open(JOINED);
  await press('club-event-leave');
  jest.useFakeTimers();
  mockLeave.mockRejectedValue(failure(429, 20_000));
  await press('club-leave-confirm');
  expect(text()).toContain('Spróbuj ponownie za 20 s.');
  await press('club-leave-stay');
  await press('club-event-leave');
  await press('club-leave-confirm');
  expect(mockLeave).toHaveBeenCalledTimes(1);
  act(() => void jest.advanceTimersByTime(20_000));
  await press('club-leave-confirm');
  expect(mockLeave).toHaveBeenCalledTimes(2);
});

test('coming back to the tab reads the event again', async () => {
  await open();
  mockHub.mockResolvedValue(JOINED);
  await act(async () => mockFocus());
  expect(mockHub).toHaveBeenCalledTimes(2);
  expect(text()).toContain('Bierzesz udział.');
});

test('joined, but the ranking cannot be read: still joined, not a failed join', async () => {
  await open();
  await press('club-event-open');
  mockHub.mockRejectedValue(failure());
  await press('club-join');
  expect(found('club-consent')).toEqual([]);
  expect(text()).toContain('Bierzesz udział.');
  expect(text()).toContain('Nie udało się teraz pobrać rankingu.');
  for (const wrong of ['Brak sieci', 'Zobacz i dołącz', 'Nie udało się dołączyć', 'jeszcze pusty']) {
    expect(text()).not.toContain(wrong);
  }
  mockHub.mockResolvedValue(JOINED);
  await press('club-ranking-retry');
  expect(text()).toContain('kasia');
});

test('left, but the state cannot be read: the card without the ranking', async () => {
  await open(JOINED);
  await press('club-event-leave');
  mockHub.mockRejectedValue(failure(500));
  await press('club-leave-confirm');
  expect(text()).toContain('Zobacz i dołącz');
  expect(text()).not.toContain('kasia');
});

test.each<['pl' | 'en', RegExp]>([
  ['pl', /jeszcze nie działa/],
  ['en', /does not work .*yet/],
])('%s: the tab and the join window say the same about the city ranking and who sees', (locale, notYet) => {
  act(() => useI18n.getState().setLocale(locale));
  const { tabsAlpine, clubEvent } = useI18n.getState().t;
  expect(tabsAlpine.noRanking).toMatch(notYet);
  expect(clubEvent.cityRanking).toMatch(notYet);
  const who = locale === 'pl' ? /administrator i moderator Twojej organizacji/i : /administrator and moderator of your organisation/i;
  for (const sentence of [clubEvent.organiser, clubEvent.privacyRanking]) {
    expect(sentence).toMatch(who);
    expect(sentence).not.toMatch(/organizator|organiser\b/);
  }
  expect(clubEvent.organiser).toMatch(locale === 'pl' ? /Twój wynik/ : /your event result/);
});

