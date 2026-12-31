/**
 * Editor of the ride screen layout (UKLAD-JAZDY-02, MAPA-JAZDA-01).
 *
 * It gets the present values ready and reads nothing of the recording. Changes
 * live in a draft in memory; only "Done" saves them, so a killed app keeps the
 * last saved layout. "Cancel" and system "Back" drop them, after asking. It
 * writes nothing but the layout. Whoever takes it off the screen, as STOP does,
 * drops the draft at once.
 *
 * Editing is allowed before a ride, on pause and while standing (UKLAD-JAZDY-02,
 * decision 4). When the ride starts moving, the finished changes are saved (a
 * held field and an open panel or question count for nothing) and the editor
 * closes with a message for the ride screen. The layout from before that edit can
 * be brought back once, in the same ride. A layout that was just taken back this
 * way is never offered again.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { useAccount } from '../../../hooks/useAccount';
import { useI18n } from '../../../i18n/useI18n';
import { AlpineButton } from '../../../presentation/alpine/AlpineButton';
import { AlpineScreen } from '../../../presentation/alpine/AlpineScreen';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { Rows, SectionTitle } from '../../../presentation/alpine/AppParts';
import { getAlpineIcon } from '../../../presentation/alpine/icons';
import { alpineColumnWidth } from '../../../presentation/alpine/styleHelpers';
import { guardWith } from '../../../ride/guard';
import { RIDE_MAP_ENABLED } from '../../../ride/rideViews';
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
  shownScreens,
  type FieldData,
  type FieldSize,
  type ScreenKind,
  type ScreenLayout,
} from '../../../ride/screenLayout';
import { useSimpleRide } from '../../../ride/simpleRide';
import { accountStorage } from '../../../services/accountKeys';
import { getActiveGpsOwner } from '../../../services/gpsOwner';
import { ALPINE_NIGHT_RIDE } from '../../../theme/alpineIvory';
import { ALPINE_SCREEN_PADDING } from '../../../theme/alpineIvoryParts';
import type { RideReading } from '../alpine/rideReading';
import { RideValue } from '../grid/RideValue';
import { RIDE_SIDE } from '../grid/fieldSizes';
import { Choice } from './Choice';
import { LayoutGrid } from './LayoutGrid';
import { editorLook } from './editorLook';

const SIZES: FieldSize[] = ['small', 'wide', 'large'];
const DATA: FieldData[] = ['speed', 'distance', 'time', 'avgSpeed', 'elevation', 'clock', 'battery', 'map'];
type Question = 'reset' | 'remove' | 'add' | 'discard';
/** `moving`: riding, neither paused nor standing. Telling them apart is the host's job. */
export type RideStillness = 'none' | 'paused' | 'standing' | 'moving';

export interface RideLayoutEditorProps {
  ride: RideStillness;
  /**
   * The ride being recorded or paused; null when there is none. It has to come no later than
   * `moving`, in the same render (`useRideMotion` does that): the way back is kept for this ride.
   */
  rideId: string | null;
  /** The present values as on the ride screen. Without a ride the fields show dashes. */
  reading: RideReading | null;
  elevationGainM?: number;
  /** Night colours: only when opened from a ride, Settings stay in day ones. */
  night?: boolean;
  /** A part of the ride screen, above its buttons; otherwise a screen of its own. */
  embedded?: boolean;
  /** The screen of the layout to begin with. */
  firstScreen?: number;
  /** No other screen covers it: only then the system "Back" is for the editor. */
  shown?: boolean;
  /** Something of the ride screen, at the end of what scrolls. */
  footer?: React.ReactNode;
  /** With a message when the movement closed it. */
  onClose: (message?: string) => void;
  /** A failure in a touch, a gesture or a timer, which no error boundary sees. The draft is lost. */
  onError: (error: unknown) => void;
  storage?: Parameters<typeof loadScreenLayout>[0];
}

/** The draft belongs to the account that made it: with another one, or none, the editor starts anew (#471). */
export function RideLayoutEditor(props: RideLayoutEditorProps) {
  return <EditorOfAccount key={useAccount()} {...props} />;
}

function EditorOfAccount({
  ride,
  rideId,
  reading,
  elevationGainM = 0,
  night = false,
  embedded = false,
  firstScreen = 0,
  shown = true,
  footer,
  onClose,
  onError,
  storage: givenStorage,
}: RideLayoutEditorProps) {
  const { t } = useI18n();
  const copy = t.rideLayout;
  const { width, fontScale = 1 } = useWindowDimensions();
  /** Of the account that opened it: a save that comes after the account changed is dropped (#471). */
  const [storage] = useState(() => givenStorage ?? accountStorage(getAppStorage(), getActiveGpsOwner()));
  const [saved] = useState(() => loadScreenLayout(storage));
  const [draft, setDraft] = useState<ScreenLayout>(saved);
  const [page, setPage] = useState(firstScreen);
  const [selected, setSelected] = useState<number | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [failed, setFailed] = useState(false);
  const [refused] = useState(ride === 'moving');
  /** What there was when movement began; a gesture that ends later changes nothing. */
  const [ending, setEnding] = useState<{
    draft: ScreenLayout;
    saved: ScreenLayout;
    /** The way back: the layout before this edit, or the one already brought back in it. */
    base: ScreenLayout;
    rideId: string | null;
  } | null>(null);
  const [previous] = useState(() => loadPreviousLayout(storage));
  const [restored, setRestored] = useState(false);
  const simple = useSimpleRide((state) => state.on);
  const host = useRef({ onClose, onError });
  const guard = useMemo(() => guardWith(onError), [onError]);
  const { ink, mark } = editorLook(night);
  const values = { reading: ride === 'none' ? null : reading, elevationGainM, night, guard };
  const list = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // Without a map in the app the untouched default second screen is left out, as in the ride. Only
  // the last one can be, so the places are those of the draft; the open one never disappears.
  const screens = page > 0 ? draft.screens : shownScreens(draft, RIDE_MAP_ENABLED);
  const screen = Math.min(page, screens.length - 1);
  const count = screens.length;
  const fields = screens[screen]!.fields;
  const column = alpineColumnWidth(width);
  const side = column * (embedded ? RIDE_SIDE : ALPINE_SCREEN_PADDING);
  const grid = {
    width: column - 2 * side,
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
    host.current = { onClose, onError };
  }, [onClose, onError]);

  // A part of the ride screen has no title and no change of screen to tell a screen reader about it.
  useEffect(() => {
    if (embedded && !refused) AccessibilityInfo.announceForAccessibility(copy.title);
  }, [embedded, refused, copy]);

  if (ride === 'moving' && ending === null) {
    setEnding({ draft, saved, base: restored && previous ? previous.layout : saved, rideId });
  }

  useEffect(() => {
    if (ending === null) return;
    let mounted = true;
    const close = (message: string) => {
      // Through the ref: the host may pass a new function every second.
      if (mounted) guardWith(host.current.onError)(host.current.onClose)(message);
    };
    const edited = serializeScreenLayout(ending.draft) !== serializeScreenLayout(ending.saved);
    // The message comes with the answer of the save, so it never claims too much.
    void Promise.resolve()
      .then(() => {
        if (!edited) return refused ? copy.notWhileMoving : copy.rideStartedNoChange;
        saveScreenLayout(storage, ending.draft);
        try {
          const { rideId: id, base } = ending;
          // Without the number of the ride an older way back must not stay: it is not from before this edit.
          if (!id || serializeScreenLayout(ending.draft) === serializeScreenLayout(base)) forgetPreviousLayout(storage);
          else rememberPreviousLayout(storage, { rideId: id, layout: base });
        } catch {
          // Only the way back is lost; the changes are saved.
        }
        return copy.rideStarted;
      })
      .then(close, () => close(copy.rideStartedNotSaved));
    return () => {
      mounted = false;
    };
  }, [ending, refused, storage, copy]);

  useEffect(() => {
    if (!shown) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      guard(() => {
        if (ending) return;
        if (question) setQuestion(null);
        else if (selected !== null) setSelected(null);
        else cancel();
      })();
      return true;
    });
    return () => back.remove();
  }, [shown, ending, question, selected, cancel, guard]);

  const arrow = (testID: string, step: -1 | 1, label: string) => {
    const off = step < 0 ? screen === 0 : screen === count - 1;
    return (
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={guard(() => setPage(screen + step))}
        style={[styles.arrow, night ? styles.arrowNight : { borderColor: mark }, off ? styles.arrowOff : null]}
      >
        <Image accessible={false} source={getAlpineIcon(night ? 'night' : 'day', step < 0 ? 'ui-arrow-left' : 'ui-arrow-right')} style={styles.icon} />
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
      tone={night ? 'ride' : 'secondary'}
      night={night}
      arrow={false}
      label={label}
      disabled={disabled}
      onPress={guard(onPress)}
      style={styles.button}
    />
  );
  const pair = (first: React.ReactNode, second: React.ReactNode) => (
    <View style={styles.pair}>
      <View style={styles.half}>{first}</View>
      <View style={styles.half}>{second}</View>
    </View>
  );

  if (ending || ride === 'moving') return null;

  const answer = (layout: ScreenLayout, show: number) => {
    setDraft(layout);
    setPage(show);
    setQuestion(null);
  };
  const add = (kind: ScreenKind) => answer(addScreen(draft, kind, RIDE_MAP_ENABLED), count);

  if (question) {
    return (
      <Page key="question" testID="layout-question" embedded={embedded} night={night}>
        <AlpineText variant="title" color={ink} maxFontSizeMultiplier={1.4} style={styles.gap}>
          {question === 'add'
            ? copy.newScreen
            : question === 'reset'
              ? copy.resetTitle
              : question === 'discard'
                ? copy.discardTitle
                : copy.removeScreenTitle.replace('{n}', String(screen + 1))}
        </AlpineText>
        {question === 'add' ? null : (
          <AlpineText color={ink} style={styles.gap}>
            {question === 'reset'
              ? RIDE_MAP_ENABLED
                ? copy.resetBody
                : copy.resetBodyOne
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
            button('layout-confirm', copy.discard, () => onClose())
          ) : (
            button('layout-confirm', copy.remove, () =>
              answer(removeScreen(draft, screen, RIDE_MAP_ENABLED), Math.max(0, screen - 1)),
            )
          )}
          {button('layout-dismiss', question === 'discard' ? copy.keepEditing : copy.cancel, () =>
            setQuestion(null),
          )}
        </View>
      </Page>
    );
  }

  const field = selected === null ? undefined : fields[selected];
  if (field && selected !== null) {
    // The map is no choice before the app has one, but a field that has it still says so.
    const offered = DATA.filter((data) => data !== 'map' || RIDE_MAP_ENABLED || field.data === 'map');
    const spare = offered.find((data) => addField(draft, screen, { data, size: 'small' }) !== draft);
    const allShown = offered.every((data) => data === 'map' || fields.some((f) => f.data === data));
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
      <Page key="field" testID="layout-field-panel" embedded={embedded} night={night}>
        {button('layout-back', t.auth.backToWelcome, () => setSelected(null))}
        <AlpineText variant="title" color={ink} maxFontSizeMultiplier={1.4} style={styles.gap}>
          {`${copy.field}: ${copy.fields[field.data]}`}
        </AlpineText>
        <SectionTitle color={ink}>{copy.size}</SectionTitle>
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
                  night={night}
                  onPress={guard(() => setDraft(next))}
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
          {noAdding ? <AlpineText color={ink}>{noAdding}</AlpineText> : null}
        </View>
        <SectionTitle color={ink}>{copy.data}</SectionTitle>
        <View accessibilityRole="radiogroup" accessibilityLabel={copy.data}>
          <Rows>
            {offered.map((data) => {
              const next = setFieldData(draft, screen, selected, data);
              const current = data === field.data;
              const blocked = !current && next === draft;
              const choice = (value: string, spoken?: string) => (
                <Choice
                  key={data}
                  testID={`layout-data-${data}`}
                  label={copy.fields[data]}
                  value={value}
                  spoken={spoken}
                  selected={current}
                  reason={blocked ? (data === 'map' ? copy.mapNoRoom : copy.noRoom) : undefined}
                  night={night}
                  onPress={guard(() => {
                    setDraft(next);
                    setSelected(next.screens[screen]!.fields.findIndex((f) => f.data === data));
                  })}
                />
              );
              if (data === 'map') return choice(copy.largeOnly);
              return (
                <RideValue key={data} {...values} data={data} shown>
                  {({ value, unit, spoken }) => choice([value, unit].filter(Boolean).join(' '), spoken)}
                </RideValue>
              );
            })}
          </Rows>
        </View>
      </Page>
    );
  }

  return (
    <Page key="editor" testID="layout-editor" embedded={embedded} night={night} scroll={false}>
      {/* Above the fields and out of the scrolled part, so both are always within reach. */}
      <View testID="layout-bar" style={styles.bar}>
        <AlpineButton
          testID="layout-cancel"
          tone={night ? 'ride' : 'secondary'}
          night={night}
          arrow={false}
          label={copy.cancel}
          onPress={guard(cancel)}
          style={styles.barButton}
        />
        <AlpineButton
          testID="layout-done"
          tone={night ? 'ride' : 'primary'}
          night={night}
          arrow={false}
          label={copy.done}
          onPress={guard(done)}
          style={styles.barButton}
        />
      </View>
      {failed ? (
        <AlpineText color={ink} accessibilityLiveRegion="assertive" style={styles.failed}>
          {copy.saveFailed}
        </AlpineText>
      ) : null}
      {/* From gesture-handler: a pull on a field's corner must not scroll it. */}
      <ScrollView
        ref={list}
        testID="layout-scroll"
        // From edge to edge, so nothing is cut off at the sides.
        style={[styles.fill, { marginHorizontal: -side }]}
        contentContainerStyle={[styles.scrolled, { paddingHorizontal: side }]}
      >
        {embedded ? null : (
          <AlpineText variant="title" color={ink} maxFontSizeMultiplier={1.4} style={styles.gap}>
            {copy.title}
          </AlpineText>
        )}
        {simple ? (
          <AlpineText testID="layout-simple-ride" color={ink} style={styles.gap}>
            {copy.simpleInEditor}
          </AlpineText>
        ) : null}
        <LayoutGrid
          {...values}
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
            <AlpineText variant="label" color={ink} accessibilityLiveRegion="polite" style={styles.pagerText}>
              {copy.screenOf.replace('{n}', String(screen + 1)).replace('{count}', String(count))}
            </AlpineText>
            {arrow('layout-next', 1, copy.next)}
          </View>
          {pair(
            button(
              'layout-add-screen',
              copy.addScreen,
              // One kind of screen is nothing to ask about.
              () => (RIDE_MAP_ENABLED ? setQuestion('add') : add('numbers')),
              count >= MAX_SCREENS,
            ),
            button('layout-remove-screen', copy.removeScreen, () => setQuestion('remove'), count <= 1),
          )}
          <AlpineText color={ink}>{`${copy.hint} ${copy.saveHint}`}</AlpineText>
          {!restored && previous && previous.rideId === rideId
            ? button('layout-restore-previous', copy.restorePrevious, () => {
                setDraft(previous.layout);
                setPage(0);
                setRestored(true);
              })
            : null}
          {button('layout-reset', copy.reset, () => setQuestion('reset'))}
        </View>
        {footer}
      </ScrollView>
    </Page>
  );
}

interface PageProps {
  testID: string;
  embedded: boolean;
  night: boolean;
  /** `false`: the content scrolls itself. */
  scroll?: boolean;
  children: React.ReactNode;
}

/** One view of the editor: a whole screen, or the place of the fields on the ride screen. */
function Page({ testID, embedded, night, scroll = true, children }: PageProps) {
  if (!embedded) {
    return (
      <AlpineScreen testID={testID} night={night} scroll={scroll}>
        {children}
      </AlpineScreen>
    );
  }
  return (
    <View testID={testID} style={[styles.fill, styles.embedded]}>
      {scroll ? <ScrollView style={styles.fill}>{children}</ScrollView> : children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  embedded: { marginTop: 10 },
  scrolled: { paddingVertical: 12 },
  bar: { flexDirection: 'row', gap: 10 },
  // Half of the row each, with room for the whole word at 200 % text on a 360 px screen.
  barButton: { flex: 1, width: 'auto', minWidth: 0, minHeight: 48, paddingVertical: 4, paddingHorizontal: 2 },
  failed: { marginTop: 8 },
  gap: { marginBottom: 12 },
  pager: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pagerText: { flex: 1, textAlign: 'center' },
  arrow: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowNight: { borderColor: ALPINE_NIGHT_RIDE.speedBorder, backgroundColor: ALPINE_NIGHT_RIDE.speedFace },
  arrowOff: { opacity: 0.38 },
  icon: { width: 24, height: 24 },
  stack: { gap: 10, marginTop: 12, marginBottom: 12 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // Side by side when the words fit, otherwise one under the other.
  half: { flexGrow: 1, flexBasis: 140 },
  button: { minHeight: 48, paddingHorizontal: 12 },
});
