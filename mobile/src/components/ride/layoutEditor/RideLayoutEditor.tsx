/**
 * Editor of the ride screen layout (UKLAD-JAZDY-02, MAPA-JAZDA-01), on sample data.
 *
 * Not reachable from the app yet: nothing imports it. Changes live in a draft in
 * memory; only "Done" saves them, so a killed app keeps the last saved layout.
 * "Cancel" and system "Back" drop them, after asking. It writes nothing but the
 * layout.
 *
 * Editing is allowed before a ride, on pause and while standing (UKLAD-JAZDY-02,
 * decision 4). When the ride starts moving, the finished changes are saved (a
 * held field and an open panel or question count for nothing), the editor closes
 * and only a message is left for a few seconds, then `onClose`. The host shows
 * the ride screen under it and keeps it mounted until then. The layout from
 * before that edit can be brought back once, in the same ride.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  Image,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { getAppStorage } from '../../../bootstrap/storage';
import { useI18n } from '../../../i18n/useI18n';
import { AlpineButton } from '../../../presentation/alpine/AlpineButton';
import { AlpineScreen } from '../../../presentation/alpine/AlpineScreen';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { Rows, SectionTitle } from '../../../presentation/alpine/AppParts';
import { getAlpineIcon } from '../../../presentation/alpine/icons';
import { alpineColumnWidth } from '../../../presentation/alpine/styleHelpers';
import {
  GRID_HEIGHT_BUDGET_DP,
  MAX_SCREENS,
  addField,
  addScreen,
  createDefaultScreenLayout,
  forgetPreviousLayout,
  loadPreviousLayout,
  loadScreenLayout,
  moveField,
  rememberPreviousLayout,
  removeField,
  removeScreen,
  resizeField,
  saveScreenLayout,
  serializeScreenLayout,
  setFieldData,
  type FieldData,
  type FieldSize,
  type ScreenKind,
  type ScreenLayout,
} from '../../../ride/screenLayout';
import { ALPINE_DAY } from '../../../theme/alpineIvory';
import { ALPINE_SCREEN_PADDING } from '../../../theme/alpineIvoryParts';
import { Choice } from './Choice';
import { LayoutGrid, sampleText } from './LayoutGrid';

const SIZES: FieldSize[] = ['small', 'wide', 'large'];
const DATA: FieldData[] = ['speed', 'distance', 'time', 'avgSpeed', 'elevation', 'clock', 'battery', 'map'];
type Question = 'reset' | 'remove' | 'add' | 'discard';
/** How long the message stays after movement closed the editor. */
export const NOTICE_MS = 5000;
/** `moving`: riding, neither paused nor standing. Telling them apart is the host's job. */
export type RideStillness = 'none' | 'paused' | 'standing' | 'moving';

export interface RideLayoutEditorProps {
  ride: RideStillness;
  /** The ride being recorded or paused; null when there is none. */
  rideId: string | null;
  onClose: () => void;
  storage?: Parameters<typeof loadScreenLayout>[0];
}

export function RideLayoutEditor({ ride, rideId, onClose, storage = getAppStorage() }: RideLayoutEditorProps) {
  const { t, locale } = useI18n();
  const copy = t.rideLayout;
  const { width, fontScale = 1 } = useWindowDimensions();
  const [saved] = useState(() => loadScreenLayout(storage));
  const [draft, setDraft] = useState<ScreenLayout>(saved);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [failed, setFailed] = useState(false);
  /** Set once movement has closed the editor; stopping again does not reopen it. */
  const [notice, setNotice] = useState<string | null>(() => (ride === 'moving' ? copy.notWhileMoving : null));
  /** What there was when movement began; a gesture that ends later changes nothing. */
  const [ending, setEnding] = useState<{ draft: ScreenLayout; saved: ScreenLayout; rideId: string | null } | null>(null);
  const [previous] = useState(() => loadPreviousLayout(storage));
  const [restored, setRestored] = useState(false);
  const close = useRef(onClose);
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const screen = Math.min(page, draft.screens.length - 1);
  const count = draft.screens.length;
  const fields = draft.screens[screen]!.fields;
  const column = alpineColumnWidth(width);
  const grid = {
    width: column * (1 - 2 * ALPINE_SCREEN_PADDING),
    // Larger text gets higher fields; the whole editor scrolls.
    height: GRID_HEIGHT_BUDGET_DP * Math.min(Math.max(fontScale, 1), 1.4),
  };

  // Compared by content: a change that was taken back is not asked about.
  const changed = serializeScreenLayout(draft) !== serializeScreenLayout(saved);
  const cancel = useCallback(() => {
    if (changed) setQuestion('discard');
    else onClose();
  }, [changed, onClose]);

  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  if (ride === 'moving' && notice === null && ending === null) setEnding({ draft, saved, rideId });

  useEffect(() => {
    if (ending === null) return;
    const edited = serializeScreenLayout(ending.draft) !== serializeScreenLayout(ending.saved);
    // The message comes with the answer of the save, so it never claims too much.
    void Promise.resolve()
      .then(() => {
        if (!edited) return copy.rideStartedNoChange;
        saveScreenLayout(storage, ending.draft);
        try {
          if (ending.rideId) rememberPreviousLayout(storage, { rideId: ending.rideId, layout: ending.saved });
        } catch {
          // Only the way back is lost; the changes are saved.
        }
        return copy.rideStarted;
      })
      .then(setNotice, () => setNotice(copy.rideStartedNotSaved));
  }, [ending, storage, copy]);

  useEffect(() => {
    if (notice === null) return;
    AccessibilityInfo.announceForAccessibility(notice);
    // Through the ref: a host that passes a new function every second must not restart the time.
    const timer = setTimeout(() => close.current(), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (notice !== null || ending) onClose();
      else if (question) setQuestion(null);
      else if (selected !== null) setSelected(null);
      else cancel();
      return true;
    });
    return () => back.remove();
  }, [notice, ending, question, selected, cancel, onClose]);

  const arrow = (testID: string, step: -1 | 1, label: string) => {
    const off = step < 0 ? screen === 0 : screen === count - 1;
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={() => setPage(screen + step)}
        style={[styles.arrow, off ? styles.arrowOff : null]}
      >
        <Image accessible={false} source={getAlpineIcon('day', step < 0 ? 'ui-arrow-left' : 'ui-arrow-right')} style={styles.icon} />
      </Pressable>
    );
  };

  const done = () => {
    // Nothing changed, nothing written: a layout of a newer app version stays.
    if (changed) {
      try {
        saveScreenLayout(storage, draft);
      } catch {
        setFailed(true);
        return;
      }
    }
    try {
      if (loadPreviousLayout(storage)) forgetPreviousLayout(storage);
    } catch {
      // It stays on offer until the ride ends.
    }
    onClose();
  };

  const button = (testID: string, label: string, onPress: () => void, disabled = false, hint?: string) => (
    <AlpineButton
      testID={testID}
      accessibilityHint={hint}
      tone="secondary"
      arrow={false}
      label={label}
      disabled={disabled}
      onPress={onPress}
      style={styles.button}
    />
  );
  const pair = (first: React.ReactNode, second: React.ReactNode) => (
    <View style={styles.pair}>
      <View style={styles.half}>{first}</View>
      <View style={styles.half}>{second}</View>
    </View>
  );

  if (notice !== null || ending || ride === 'moving') {
    return notice === null ? null : (
      <View testID="layout-notice" accessibilityRole="alert" style={styles.notice}>
        <AlpineText variant="label">{notice}</AlpineText>
      </View>
    );
  }

  if (question) {
    const answer = (layout: ScreenLayout, show: number) => {
      setDraft(layout);
      setPage(show);
      setQuestion(null);
    };
    const add = (kind: ScreenKind) => answer(addScreen(draft, kind), count);
    return (
      <AlpineScreen key="question" testID="layout-question">
        <AlpineText variant="title" maxFontSizeMultiplier={1.4} style={styles.gap}>
          {question === 'add'
            ? copy.newScreen
            : question === 'reset'
              ? copy.resetTitle
              : question === 'discard'
                ? copy.discardTitle
                : copy.removeScreenTitle.replace('{n}', String(screen + 1))}
        </AlpineText>
        {question === 'add' ? null : (
          <AlpineText style={styles.gap}>
            {question === 'reset'
              ? copy.resetBody
              : question === 'discard'
                ? copy.discardBody
                : copy.removeScreenBody}
          </AlpineText>
        )}
        <View style={styles.stack}>
          {question === 'add' ? (
            <>
              {button('layout-add-numbers', copy.numbersScreen, () => add('numbers'))}
              {button('layout-add-map', copy.mapScreen, () => add('map'))}
            </>
          ) : question === 'reset' ? (
            button('layout-confirm', copy.restore, () => answer(createDefaultScreenLayout(), 0))
          ) : question === 'discard' ? (
            button('layout-confirm', copy.discard, onClose)
          ) : (
            button('layout-confirm', copy.remove, () =>
              answer(removeScreen(draft, screen), Math.max(0, screen - 1)),
            )
          )}
          {button('layout-dismiss', question === 'discard' ? copy.keepEditing : copy.cancel, () =>
            setQuestion(null),
          )}
        </View>
      </AlpineScreen>
    );
  }

  const field = selected === null ? undefined : fields[selected];
  if (field && selected !== null) {
    const spare = DATA.find((data) => addField(draft, screen, { data, size: 'small' }) !== draft);
    const allShown = DATA.every((data) => data === 'map' || fields.some((f) => f.data === data));
    const noAdding = spare ? undefined : allShown ? copy.addAllUsed : copy.addNoRoom;
    const isMap = field.data === 'map';
    const move = (step: -1 | 1) => {
      const next = moveField(draft, screen, selected, selected + step);
      if (next === draft) return;
      setDraft(next);
      setSelected(selected + step);
    };
    const canMove = (step: -1 | 1) => moveField(draft, screen, selected, selected + step) !== draft;
    return (
      // The keys give every view its own scroll position.
      <AlpineScreen key="field" testID="layout-field-panel">
        {button('layout-back', t.auth.backToWelcome, () => setSelected(null))}
        <AlpineText variant="title" maxFontSizeMultiplier={1.4} style={styles.gap}>
          {`${copy.field}: ${copy.fields[field.data]}`}
        </AlpineText>
        <SectionTitle>{copy.size}</SectionTitle>
        <View accessibilityRole="radiogroup" accessibilityLabel={copy.size}>
          <Rows>
            {SIZES.map((size) => {
              const next = resizeField(draft, screen, selected, size);
              const current = size === field.size;
              return (
                <Choice
                  key={size}
                  testID={`layout-size-${size}`}
                  label={copy.sizes[size]}
                  selected={current}
                  reason={current || next !== draft ? undefined : isMap ? copy.mapOnlyLarge : copy.noRoom}
                  onPress={() => setDraft(next)}
                />
              );
            })}
          </Rows>
        </View>
        <View style={styles.stack}>
          {pair(
            button('layout-earlier', copy.moveEarlier, () => move(-1), !canMove(-1)),
            button('layout-later', copy.moveLater, () => move(1), !canMove(1)),
          )}
          {pair(
            button(
              'layout-add-field',
              copy.addField,
              () => {
                setDraft(addField(draft, screen, { data: spare!, size: 'small' }));
                setSelected(fields.length);
              },
              !spare,
              noAdding,
            ),
            button(
                'layout-remove-field',
                copy.removeField,
                () => {
                  setDraft(removeField(draft, screen, selected));
                  setSelected(null);
                },
                removeField(draft, screen, selected) === draft,
              ),
          )}
          {noAdding ? <AlpineText>{noAdding}</AlpineText> : null}
        </View>
        <SectionTitle>{copy.data}</SectionTitle>
        <View accessibilityRole="radiogroup" accessibilityLabel={copy.data}>
          <Rows>
            {DATA.map((data) => {
              const next = setFieldData(draft, screen, selected, data);
              const current = data === field.data;
              const sample = data === 'map' ? null : sampleText(data, locale);
              const blocked = !current && next === draft;
              return (
                <Choice
                  key={data}
                  testID={`layout-data-${data}`}
                  label={copy.fields[data]}
                  value={sample ? [sample.value, sample.unit].filter(Boolean).join(' ') : copy.largeOnly}
                  selected={current}
                  reason={blocked ? (data === 'map' ? copy.mapNoRoom : copy.noRoom) : undefined}
                  onPress={() => {
                    setDraft(next);
                    setSelected(next.screens[screen]!.fields.findIndex((f) => f.data === data));
                  }}
                />
              );
            })}
          </Rows>
        </View>
      </AlpineScreen>
    );
  }

  return (
    // Its own list, from gesture-handler: a pull on a field's corner must not scroll it.
    <AlpineScreen key="editor" testID="layout-editor" scroll={false} contentStyle={styles.bare}>
      <ScrollView
        ref={list}
        testID="layout-scroll"
        contentContainerStyle={[styles.scrolled, { paddingHorizontal: column * ALPINE_SCREEN_PADDING }]}
      >
        <AlpineText variant="title" maxFontSizeMultiplier={1.4}>
          {copy.title}
        </AlpineText>
        <AlpineText style={styles.gap}>{copy.sample}</AlpineText>
        <LayoutGrid
          layout={draft}
          screen={screen}
          grid={grid}
          onChange={setDraft}
          onOpenField={setSelected}
          scrollRef={list}
        />
        <View style={styles.stack}>
          <View style={styles.pager}>
            {arrow('layout-previous', -1, copy.previous)}
            <AlpineText variant="label" accessibilityLiveRegion="polite" style={styles.pagerText}>
              {copy.screenOf.replace('{n}', String(screen + 1)).replace('{count}', String(count))}
            </AlpineText>
            {arrow('layout-next', 1, copy.next)}
          </View>
          {pair(
            button('layout-add-screen', copy.addScreen, () => setQuestion('add'), count >= MAX_SCREENS),
            button('layout-remove-screen', copy.removeScreen, () => setQuestion('remove'), count <= 1),
          )}
          <AlpineText>{copy.hint}</AlpineText>
          {!restored && previous && previous.rideId === rideId
          ? button('layout-restore-previous', copy.restorePrevious, () => {
              setDraft(previous.layout);
              setPage(0);
              setRestored(true);
            })
          : null}
        {button('layout-reset', copy.reset, () => setQuestion('reset'))}
          {failed ? <AlpineText accessibilityLiveRegion="assertive">{copy.saveFailed}</AlpineText> : null}
          {button('layout-cancel', copy.cancel, cancel)}
          <AlpineButton testID="layout-done" arrow={false} label={copy.done} onPress={done} />
        </View>
      </ScrollView>
    </AlpineScreen>
  );
}

const styles = StyleSheet.create({
  bare: { paddingHorizontal: 0, paddingVertical: 0 },
  scrolled: { paddingVertical: 16 },
  notice: {
    margin: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: ALPINE_DAY.label,
    backgroundColor: ALPINE_DAY.field,
  },
  gap: { marginBottom: 12 },
  pager: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pagerText: { flex: 1, textAlign: 'center' },
  arrow: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: ALPINE_DAY.label,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowOff: { opacity: 0.38 },
  icon: { width: 24, height: 24 },
  stack: { gap: 10, marginTop: 12, marginBottom: 12 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // Side by side when the words fit, otherwise one under the other.
  half: { flexGrow: 1, flexBasis: 140 },
  button: { minHeight: 48, paddingHorizontal: 12 },
});
