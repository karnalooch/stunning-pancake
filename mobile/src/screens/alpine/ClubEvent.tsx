import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useClubEvent } from '../../hooks/useClubEvent';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AboveTabBarContext, AlpineScreen } from '../../presentation/alpine/AlpineScreen';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { AlpineTile } from '../../presentation/alpine/AlpineTile';
import { LoadingNotice, SectionTitle } from '../../presentation/alpine/AppParts';
import { ALPINE_EYE_ICON, ALPINE_STATUS_ICONS } from '../../presentation/alpine/icons';
import { alpineGradient } from '../../presentation/alpine/styleHelpers';
import { EntryBackRow, EntryLink, EntryNotice } from '../../presentation/entry/parts';
import { EventService, type EventSummary, type LeaderboardEntry } from '../../services/api';
import { NetworkAppError, isNoConnection } from '../../services/appError';
import { ALPINE_DAY, ALPINE_DAY_COMPONENT, ALPINE_RADIUS } from '../../theme/alpineIvory';
import { ALPINE_CLUB } from '../../theme/alpineIvoryParts';

/** `unknown`: no answer or an error of the server, which may have done it all the same. */
type Problem = { kind: 'unknown' | 'refused' | 'failed' } | { kind: 'busy'; seconds: number };

/**
 * Joining or leaving: one request at a time however often the button is touched, and after
 * a 429 nothing is sent before the time the server asked for.
 */
function useEventAction(refusals: number[]) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const running = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waiting = problem?.kind === 'busy';

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const reset = () => {
    // The wait the server asked for outlives the window it was shown in.
    if (!waiting) setProblem(null);
  };

  /** `null`: nothing was sent. */
  const run = async (request: () => Promise<unknown>): Promise<'done' | Problem['kind'] | null> => {
    if (running.current || waiting) return null;
    running.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await request();
      return 'done';
    } catch (cause) {
      const context = cause instanceof NetworkAppError ? cause.context : undefined;
      const retryAfter = Number(context?.retryAfterMs) || 0;
      const status = Number(context?.status);
      if (status === 429 && retryAfter > 0) {
        setProblem({ kind: 'busy', seconds: Math.ceil(retryAfter / 1000) });
        timer.current = setTimeout(() => setProblem(null), retryAfter);
        return 'busy';
      }
      const kind = isNoConnection(cause) || status === 408 || status >= 500
        ? 'unknown'
        : refusals.includes(status) ? 'refused' : 'failed';
      setProblem({ kind });
      return kind;
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return { busy, waiting, problem, run, reset };
}

/** "4 stycznia – 28 lutego", in the time zone of the phone. */
function eventDates(event: EventSummary, locale: string): string {
  return [event.start_date, event.end_date]
    .map((iso) => new Date(iso).toLocaleDateString(locale === 'pl' ? 'pl-PL' : 'en-GB', { day: 'numeric', month: 'long' }))
    .join(' – ');
}

function rideCount(count: number, copy: { ridesOne: string; ridesFew: string; ridesMany: string }): string {
  const few = count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14);
  const form = count === 1 ? copy.ridesOne : few ? copy.ridesFew : copy.ridesMany;
  return form.replace('{n}', String(count));
}

/** Event section of the tab "Klub" (KLUB-01): card, consent, ranking and leaving. */
export function ClubEvent() {
  const { t, locale } = useI18n();
  const copy = t.clubEvent;
  const { state, refresh, retry, settle } = useClubEvent();
  useRefreshOnFocus(useCallback(() => void refresh(), [refresh]));

  const [consent, setConsent] = useState<EventSummary | null>(null);
  const [privacy, setPrivacy] = useState(false);
  const [leaving, setLeaving] = useState<EventSummary | null>(null);
  // 400: the event no longer takes entries; 404: it is gone.
  const joining = useEventAction([400, 404]);
  // 404 or 405: a server without /leave/.
  const quitting = useEventAction([404, 405]);

  const closeConsent = () => {
    if (joining.busy) return;
    setConsent(null);
    setPrivacy(false);
    // A refusal means the card is out of date.
    if (joining.problem?.kind === 'refused') void refresh();
    joining.reset();
  };
  const closeSheet = () => {
    if (quitting.busy) return;
    setLeaving(null);
    if (quitting.problem?.kind === 'refused') void refresh();
    quitting.reset();
  };
  /**
   * Sends and reads the state again. An answered request closes the window and shows at once.
   * Without an answer the window closes only when the server shows that it was done.
   */
  const send = async (
    action: ReturnType<typeof useEventAction>,
    event: EventSummary,
    takingPart: boolean,
    close: () => void,
  ) => {
    const result = await action.run(() => (takingPart ? EventService.join(event.id) : EventService.leave(event.id)));
    if (result === 'done') {
      close();
      await settle(event.id, takingPart);
    }
    if (result !== 'unknown') return;
    const now = await refresh();
    if (now.kind === 'event' && now.event.id === event.id && now.participating === takingPart) {
      close();
      action.reset();
    }
  };
  const join = (event: EventSummary) =>
    send(joining, event, true, () => {
      setConsent(null);
      setPrivacy(false);
    });
  const leave = (event: EventSummary) => send(quitting, event, false, () => setLeaving(null));

  const problemText = (action: 'join' | 'leave', problem: Problem | null) => {
    if (!problem) return null;
    if (problem.kind === 'busy') return copy.busy.replace('{n}', String(problem.seconds));
    if (problem.kind === 'unknown') return copy.unknown;
    if (problem.kind === 'refused') return action === 'join' ? copy.joinClosed : copy.leaveUnavailable;
    return action === 'join' ? copy.joinFailed : copy.leaveFailed;
  };
  const joinProblem = problemText('join', joining.problem);
  const leaveProblem = problemText('leave', quitting.problem);

  return (
    <View style={styles.section}>
      <SectionTitle>{copy.section}</SectionTitle>
      {state.kind === 'loading' ? <LoadingNotice text={copy.loading} /> : null}

      {state.kind === 'offline' || state.kind === 'error' ? (
        <AlpineTile testID={`club-event-${state.kind}`} style={styles.block}>
          {state.kind === 'offline' ? (
            <Image accessible={false} source={ALPINE_STATUS_ICONS.offline} style={styles.offlineIcon} />
          ) : null}
          <AlpineText variant="label" style={styles.strong}>
            {state.kind === 'offline' ? copy.offlineTitle : copy.errorTitle}
          </AlpineText>
          {state.kind === 'offline' ? <AlpineText>{copy.offlineBody}</AlpineText> : null}
          <AlpineButton testID="club-event-retry" tone="secondary" arrow={false} label={t.common.retry} onPress={retry} />
        </AlpineTile>
      ) : null}

      {state.kind === 'none' ? (
        <AlpineTile testID="club-event-none" style={styles.block}>
          <AlpineText variant="label" style={styles.strong}>
            {copy.noneTitle}
          </AlpineText>
          <AlpineText>{copy.noneBody}</AlpineText>
        </AlpineTile>
      ) : null}

      {state.kind === 'event' ? (
        <>
          <AlpineTile testID="club-event" style={styles.block}>
            <AlpineText variant="label" accessibilityRole="header" style={styles.name}>
              {state.event.title}
            </AlpineText>
            <AlpineText variant="caption">{eventDates(state.event, locale)}</AlpineText>
            {state.participating ? (
              <AlpineText>{copy.takingPart}</AlpineText>
            ) : (
              <>
                <AlpineText>{copy.counted}</AlpineText>
                <TestRanking />
                <AlpineButton
                  testID="club-event-open"
                  arrow={false}
                  label={copy.open}
                  onPress={() => setConsent(state.event)}
                />
              </>
            )}
          </AlpineTile>
          {state.participating ? (
            <View style={styles.ranking}>
              <TestRanking />
              {state.ranking === 'loading' ? <LoadingNotice text={copy.rankingLoading} /> : null}
              {state.ranking === 'failed' ? (
                <AlpineTile testID="club-ranking-failed" style={styles.block}>
                  <AlpineText>{copy.rankingFailed}</AlpineText>
                  <AlpineButton
                    testID="club-ranking-retry"
                    tone="secondary"
                    arrow={false}
                    label={t.common.retry}
                    onPress={() => void settle(state.event.id, true)}
                  />
                </AlpineTile>
              ) : null}
              {!state.ranking && state.rows.length === 0 && !state.below ? (
                <AlpineTile testID="club-event-empty" style={styles.block}>
                  <AlpineText variant="label" style={styles.strong}>
                    {copy.emptyTitle}
                  </AlpineText>
                  <AlpineText>{copy.emptyBody}</AlpineText>
                </AlpineTile>
              ) : null}
              {state.rows.map((row) => (
                <RankRow key={row.user_id ?? row.rank} row={row} />
              ))}
              {state.below ? (
                <RankRow row={{ rank: state.below.rank, score_km: state.below.km, is_me: true }} />
              ) : null}
              <AlpineButton
                testID="club-event-leave"
                tone="secondary"
                arrow={false}
                label={copy.leave}
                onPress={() => setLeaving(state.event)}
              />
            </View>
          ) : null}
        </>
      ) : null}

      {consent ? (
        <Modal visible onRequestClose={privacy ? () => setPrivacy(false) : closeConsent}>
          {/* The window covers the tab bar, so it keeps clear of the bottom edge by itself. */}
          <AboveTabBarContext.Provider value={false}>
            <AlpineScreen testID="club-consent" scroll={false}>
              <ScrollView style={styles.fill} contentContainerStyle={styles.consent}>
                <EntryBackRow
                  label={t.auth.backToWelcome}
                  onPress={privacy ? () => setPrivacy(false) : closeConsent}
                  right={<View />}
                />
                {privacy ? (
                  <View testID="club-privacy" style={styles.consent}>
                    <AlpineText variant="title">{copy.privacyTitle}</AlpineText>
                    <AlpineText>{copy.privacyRanking}</AlpineText>
                    <AlpineText>{copy.organiser}</AlpineText>
                    <AlpineText>{copy.cityRanking}</AlpineText>
                    <AlpineText>{copy.privacyWhy}</AlpineText>
                    <AlpineText>{copy.privacyLeave}</AlpineText>
                    <AlpineText>{copy.privacyRights}</AlpineText>
                  </View>
                ) : (
                  <View style={styles.consent}>
                    <AlpineText variant="title">{copy.consentTitle}</AlpineText>
                    <View>
                      <AlpineText variant="label">{consent.title}</AlpineText>
                      <AlpineText>{eventDates(consent, locale)}</AlpineText>
                    </View>
                    <AlpineTile style={styles.seen}>
                      <AlpineText variant="label">{copy.seenBy}</AlpineText>
                      <View style={styles.seenList}>
                        <View style={styles.fill}>
                          {[copy.seenName, copy.seenKm, copy.seenRides, copy.seenPlace].map((item) => (
                            <AlpineText key={item}>{`•  ${item}`}</AlpineText>
                          ))}
                        </View>
                        <Image accessible={false} source={ALPINE_EYE_ICON} style={styles.eye} />
                      </View>
                      <AlpineText variant="caption">{copy.notSeen}</AlpineText>
                    </AlpineTile>
                    <AlpineText variant="caption">{copy.fromJoining}</AlpineText>
                    <AlpineText variant="caption">{copy.cityRanking}</AlpineText>
                    <AlpineText variant="caption">{copy.organiser}</AlpineText>
                    <EntryLink
                      testID="club-privacy-open"
                      bold
                      label={copy.more}
                      onPress={() => setPrivacy(true)}
                      style={styles.more}
                    />
                  </View>
                )}
              </ScrollView>
              {privacy ? null : (
                // Outside the scroll: both answers are in sight before the whole text is read.
                <View style={styles.footer}>
                  {joinProblem ? (
                    <EntryNotice error testID="club-join-problem">
                      <AlpineText>{joinProblem}</AlpineText>
                    </EntryNotice>
                  ) : null}
                  <AlpineButton
                    testID="club-join"
                    tone="secondary"
                    arrow={false}
                    label={copy.join}
                    busy={joining.busy}
                    disabled={joining.waiting}
                    onPress={() => void join(consent)}
                  />
                  <AlpineButton
                    testID="club-not-now"
                    tone="secondary"
                    arrow={false}
                    label={copy.notNow}
                    busy={joining.busy}
                    onPress={closeConsent}
                  />
                </View>
              )}
            </AlpineScreen>
          </AboveTabBarContext.Provider>
        </Modal>
      ) : null}

      {leaving ? (
        <Modal visible transparent onRequestClose={closeSheet}>
          <View style={styles.veil}>
            <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={closeSheet} />
            <SafeAreaView testID="club-leave-sheet" edges={['bottom']} style={styles.sheet} accessibilityViewIsModal>
              <ScrollView style={styles.shrink} contentContainerStyle={styles.sheetText}>
                <AlpineText variant="label" accessibilityRole="header" style={styles.sheetTitle}>
                  {copy.leaveTitle}
                </AlpineText>
                <AlpineText>{copy.leaveBody}</AlpineText>
              </ScrollView>
              {leaveProblem ? (
                <EntryNotice error testID="club-leave-problem">
                  <AlpineText>{leaveProblem}</AlpineText>
                </EntryNotice>
              ) : null}
              <AlpineButton
                testID="club-leave-confirm"
                tone="secondary"
                arrow={false}
                label={copy.leave}
                busy={quitting.busy}
                disabled={quitting.waiting}
                onPress={() => void leave(leaving)}
              />
              <AlpineButton
                testID="club-leave-stay"
                tone="secondary"
                arrow={false}
                label={copy.stay}
                busy={quitting.busy}
                onPress={closeSheet}
              />
            </SafeAreaView>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

function TestRanking() {
  const { t } = useI18n();
  return (
    <View style={styles.mark}>
      <AlpineText variant="label">{t.clubEvent.test}</AlpineText>
    </View>
  );
}

/** One row, read aloud as one sentence. The own one: frame, ground and a word, not colour alone. */
function RankRow({
  row,
}: {
  row: Pick<LeaderboardEntry, 'rank' | 'score_km' | 'is_me' | 'activity_count'> & { username?: string };
}) {
  const { t } = useI18n();
  const copy = t.clubEvent;
  const { fontScale } = useWindowDimensions();
  const km = `${Math.round(row.score_km ?? 0)} km`;
  const rides = row.activity_count === undefined ? null : rideCount(row.activity_count, copy);
  const spoken = [copy.place.replace('{n}', String(row.rank)), row.username, row.is_me ? copy.thatIsYou : null, rides, km]
    .filter(Boolean)
    .join(', ');
  const content = (
    <>
      <AlpineText variant="label" style={styles.place}>{`${row.rank}.`}</AlpineText>
      <View style={styles.who}>
        <View style={styles.nameLine}>
          {row.username ? <AlpineText variant="label">{row.username}</AlpineText> : null}
          {row.is_me ? (
            <View style={styles.pill}>
              <AlpineText variant="caption" color={ALPINE_DAY.edgeLight}>
                {copy.you}
              </AlpineText>
            </View>
          ) : null}
        </View>
        {rides ? <AlpineText variant="caption">{rides}</AlpineText> : null}
      </View>
      {/* Enlarged text: the distance takes a line of its own. */}
      <AlpineText variant="label" style={[styles.km, fontScale >= 1.5 ? styles.kmBelow : null]}>
        {km}
      </AlpineText>
    </>
  );
  return (
    <View accessible accessibilityLabel={spoken} testID={row.is_me ? 'club-rank-me' : 'club-rank'}>
      {row.is_me ? (
        <View style={[styles.row, styles.mine]}>{content}</View>
      ) : (
        <AlpineTile style={styles.row}>{content}</AlpineTile>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 4 },
  block: { gap: 8, paddingHorizontal: 16, paddingVertical: 14 },
  strong: { fontSize: 18 },
  name: { fontSize: 20, lineHeight: 30 },
  offlineIcon: { width: 32, height: 32 },
  mark: { borderLeftWidth: 3, borderLeftColor: ALPINE_DAY.label, paddingHorizontal: 10, paddingVertical: 2 },
  ranking: { gap: 8, marginTop: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, paddingHorizontal: 13.6 },
  mine: {
    borderWidth: 3,
    borderColor: ALPINE_DAY.label,
    borderRadius: ALPINE_RADIUS.tile,
    backgroundColor: ALPINE_CLUB.mine,
    paddingVertical: 8.4,
  },
  place: { fontSize: 18, minWidth: '10%' },
  who: { flex: 1, minWidth: '50%' },
  nameLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  pill: { backgroundColor: ALPINE_DAY.label, borderRadius: 10, paddingHorizontal: 8 },
  km: { fontSize: 20, lineHeight: 30, fontVariant: ['tabular-nums'] },
  kmBelow: { flexBasis: '100%', textAlign: 'right' },
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  consent: { gap: 8 },
  seen: { gap: 6, paddingHorizontal: 16, paddingVertical: 12 },
  seenList: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  eye: { width: 28, height: 28 },
  more: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  footer: { gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: ALPINE_DAY.line },
  veil: { flex: 1, justifyContent: 'flex-end', backgroundColor: ALPINE_CLUB.scrim },
  sheet: {
    maxHeight: '92%',
    margin: 8,
    gap: 8,
    padding: 18,
    borderWidth: 2,
    borderColor: ALPINE_DAY.edgeLight,
    borderRadius: 26,
    backgroundColor: ALPINE_DAY.bgTop,
    ...alpineGradient(ALPINE_DAY_COMPONENT.cardFace),
  },
  sheetText: { gap: 8 },
  sheetTitle: { fontSize: 22, lineHeight: 30 },
});
