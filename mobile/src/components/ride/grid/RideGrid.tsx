/**
 * The fields of the rider's own layout (UKLAD-JAZDY-02, #719, P2): up to three screens changed
 * with a swipe. A held field asks for the editor; the grid itself changes nothing. It gets ready values and reads nothing of the recording.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  AppState,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type AccessibilityActionEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { getAppStorage } from '../../../bootstrap/storage';
import { createGridFingers } from '../../../hooks/useMapPinch';
import { useI18n } from '../../../i18n/useI18n';
import { alpineColumnWidth } from '../../../presentation/alpine/styleHelpers';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { guardWith } from '../../../ride/guard';
import { RIDE_MAP_ENABLED } from '../../../ride/rideViews';
import { GRID_GAP_DP, loadScreenLayout, rowsOf, shownScreens, type Field, type RideScreen } from '../../../ride/screenLayout';
import { ALPINE_DAY, ALPINE_NIGHT_RIDE } from '../../../theme/alpineIvory';
import type { RideNumbersProps } from '../alpine/RideNumbers';
import { RideGridField, type NumberField } from './RideGridField';
import { RIDE_SIDE, causeFits, fieldWidth, rowMinHeight, rowWeight } from './fieldSizes';
import { RideMapField, type RideMapShared } from './RideMapField';

const isNumber = (field: Field): field is NumberField => field.data !== 'map';

/**
 * The fields that can be drawn. Without a map the map stays in the saved layout and only its
 * place goes to the others, and a screen with nothing but the map shows the speed.
 */
export function drawnFields({ fields }: RideScreen, map: boolean): Field[] {
  const drawn = map ? fields : fields.filter(isNumber);
  return drawn.length > 0 ? drawn : [{ data: 'speed', size: 'large' }];
}

/** A ride opens on numbers, also after a restart: the first screen without a map, if there is one. */
export function openingScreen(screens: readonly RideScreen[]): number {
  return Math.max(0, screens.findIndex(({ fields }) => fields.every(({ data }) => data !== 'map')));
}

const savedScreens = () => shownScreens(loadScreenLayout(getAppStorage()), RIDE_MAP_ENABLED);

export interface RideGridProps extends RideNumbersProps {
  elevationGainM: number;
  /** The brightness belt is open: a finger that sets it must not change the screen. */
  locked: boolean;
  onError: (error: unknown) => void;
  /** The screen to begin with, when the editor closes; otherwise the one a ride opens on. */
  openAt?: number;
  /** A field of this screen was held. Without it the fields are only read. */
  onEdit?: (screen: number) => void;
  /** What the map of this ride keeps; without it no map is drawn. */
  map?: RideMapShared;
  /** STOP was pressed: the map is taken away. */
  stopping?: boolean;
  /** Two fingers hold a screen with a map: the screens stand still. */
  mapHeld?: boolean;
  onMapHeld?: (held: boolean) => void;
}

export function RideGrid({ locked, onError, visible, openAt, onEdit, map, stopping = false, mapHeld = false, onMapHeld, ...shared }: RideGridProps) {
  const drawsMap = RIDE_MAP_ENABLED && map !== undefined;
  const { night, compact } = shared;
  const { t } = useI18n();
  const { width, fontScale = 1 } = useWindowDimensions();
  const column = alpineColumnWidth(width);
  const [screens, setScreens] = useState(savedScreens);
  const [page, setPage] = useState(() => (openAt === undefined ? openingScreen(screens) : Math.min(openAt, screens.length - 1)));
  // The layout may have been changed in Settings, which covered the ride.
  const [seen, setSeen] = useState(visible);
  if (seen !== visible) {
    setSeen(visible);
    if (visible) {
      const saved = savedScreens();
      setScreens(saved);
      setPage(Math.min(page, saved.length - 1));
    }
  }
  const [opening] = useState(() => ({ x: page * column, y: 0 }));
  const pager = useRef<ScrollView>(null);
  const laidOut = useRef(0);
  const guard = useMemo(() => guardWith(onError), [onError]);

  const copy = t.rideLayout;
  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  const screenOf = (index: number) =>
    copy.screenOf.replace('{n}', String(index + 1)).replace('{count}', String(screens.length));

  // A reason too long for the field stands under the grid, only while that field shows.
  const average = drawnFields(screens[page]!, drawsMap).find(({ data }) => data === 'avgSpeed');
  const reasonBelow =
    shared.reading.noAverage && average && !causeFits(t.rideGap.noAverageShort, average.size, column, fontScale);

  /** Under a finger and in the movement after it. */
  const follow = guard(({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const at = Math.round(nativeEvent.contentOffset.x / column);
    setPage(Math.min(Math.max(at, 0), screens.length - 1));
  });
  /** Android may forget the opening place given before the pages have their width. */
  const settle = (contentWidth: number) =>
    guard(() => {
      if (contentWidth === laidOut.current) return;
      laidOut.current = contentWidth;
      pager.current?.scrollTo({ x: page * column, animated: false });
    })();
  /** How many times a swipe may have been taken away under the finger: by Android, or as the app left. */
  const [dropped, setDropped] = useState(0);
  /** A second finger came down on a swipe, and the fingers are still there. */
  const [caught, setCaught] = useState(false);
  const [fingers] = useState(() => createGridFingers({ onCaught: setCaught, onDropped: () => setDropped((times) => times + 1) }));
  // Without a map on any screen there is nothing to zoom, and a second finger changes nothing.
  const held = mapHeld || (caught && drawsMap && screens.some(({ fields }) => !fields.every(isNumber)));
  useEffect(() => {
    const change = AppState.addEventListener('change', () => setDropped((times) => times + 1));
    return () => change.remove();
  }, []);
  // React Native puts a page right only when the finger is lifted. A swipe stopped by a second finger,
  // or taken away, would leave two halves of screens: the open one comes back.
  const settled = useRef({ held, dropped });
  useEffect(() => {
    const before = settled.current;
    if (before.held === held && before.dropped === dropped) return;
    settled.current = { held, dropped };
    guard(() => pager.current?.scrollTo({ x: page * column, animated: before.dropped === dropped }))();
  }, [held, dropped, page, column, guard]);
  const step = (event: AccessibilityActionEvent) =>
    guard(() => {
      const to = page + (['next', 'increment'].includes(event.nativeEvent.actionName) ? 1 : -1);
      if (locked || !screens[to]) return;
      pager.current?.scrollTo({ x: to * column, animated: false });
      setPage(to);
      AccessibilityInfo.announceForAccessibility(screenOf(to));
    })();

  return (
    <View testID="ride-grid" style={styles.grid}>
      <GestureDetector gesture={fingers.gesture}>
        <ScrollView
          ref={pager}
          testID="ride-grid-pager"
          horizontal
          pagingEnabled
          scrollEnabled={!locked && !held && screens.length > 1}
          showsHorizontalScrollIndicator={false}
          overScrollMode="never"
          contentOffset={opening}
          scrollEventThrottle={16}
          onScroll={follow}
          onMomentumScrollEnd={follow}
          onContentSizeChange={settle}
          // Over the side padding, so a page moves from edge to edge.
          style={[styles.pager, { marginHorizontal: -column * RIDE_SIDE }]}
        >
          {screens.map((screen, index) => {
            const open = index === page;
            return (
              <View
                key={index}
                testID={open ? 'active-ride-metrics' : undefined}
                accessibilityElementsHidden={!open}
                importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
                style={[styles.page, { width: column, paddingHorizontal: column * RIDE_SIDE }]}
              >
                {rowsOf(drawnFields(screen, drawsMap)).map((row) => (
                  <View
                    key={row[0]!.data}
                    style={[
                      styles.row,
                      {
                        flexGrow: rowWeight(row[0]!.size, fontScale),
                        minHeight: rowMinHeight(row[0]!.size, { column, compact, numbers: shared.numbers, fontScale }),
                      },
                    ]}
                  >
                    {row.map((field) => {
                      // Two resting fingers ask for a zoom, not for the editor.
                      const edit = onEdit && !locked && !held ? () => onEdit(index) : undefined;
                      return isNumber(field) ? (
                        <RideGridField
                          key={field.data}
                          {...shared}
                          field={field}
                          column={column}
                          shown={visible}
                          open={open}
                          guard={guard}
                          onEdit={edit}
                        />
                      ) : (
                        <RideMapField
                          key={field.data}
                          map={map!}
                          width={fieldWidth(field.size, column)}
                          night={night}
                          shown={visible}
                          open={open}
                          stopping={stopping}
                          onEdit={edit}
                          fingers={fingers}
                          onHeld={onMapHeld}
                        />
                      );
                    })}
                  </View>
                ))}
              </View>
            );
          })}
        </ScrollView>
      </GestureDetector>
      {screens.length > 1 ? (
        <View
          testID="ride-grid-dots"
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={screenOf(page)}
          accessibilityHint={locked ? undefined : copy.screenHint}
          accessibilityState={{ disabled: locked }}
          // Nothing is offered while the open belt holds the screen. The two standard actions are
          // for a swipe up or down, the named ones for the menu of the screen reader.
          accessibilityActions={
            locked
              ? []
              : [
                  ...(page < screens.length - 1 ? [{ name: 'increment' }, { name: 'next', label: copy.next }] : []),
                  ...(page > 0 ? [{ name: 'decrement' }, { name: 'previous', label: copy.previous }] : []),
                ]
          }
          onAccessibilityAction={step}
          style={styles.dots}
        >
          {screens.map((_, index) => (
            <View
              key={index}
              style={[styles.dot, { borderColor: ink }, index === page ? [styles.dotOpen, { backgroundColor: ink }] : null]}
            />
          ))}
        </View>
      ) : null}
      {reasonBelow ? (
        // A screen reader has heard it at the field.
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <AlpineText testID="ride-no-average" color={ink} style={styles.reason}>
            {`${t.rideLayout.fields.avgSpeed}: ${t.rideGap.noAverage}`}
          </AlpineText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexGrow: 1 },
  pager: { flexGrow: 1, flexShrink: 0 },
  // The bottom is for the shadow, which the pager would cut off.
  page: { paddingTop: GRID_GAP_DP, paddingBottom: 4, rowGap: GRID_GAP_DP },
  row: { flexDirection: 'row', flexBasis: 0, flexShrink: 0, columnGap: GRID_GAP_DP },
  dots: { height: 20, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 9, height: 9, borderRadius: 5, borderWidth: 2 },
  dotOpen: { width: 22 },
  reason: { textAlign: 'center' },
});
