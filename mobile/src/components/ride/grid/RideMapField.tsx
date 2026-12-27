/**
 * The map as a field of the ride screen (MAPA-JAZDA-01, #719, P6b). It gets copies of the position
 * and of the line, reads nothing of the recording and has nothing that could steer it.
 *
 * MapLibre is mounted only for a map the rider can see, with a position of this ride and with the
 * marker of the crash guard stored. In every other case the field says why, or stays empty.
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
  type LayoutChangeEvent,
} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { useIsFocused } from '@react-navigation/native';
import { GestureDetector } from 'react-native-gesture-handler';
import { useKeepScreenOnWithMap } from '../../../hooks/useKeepScreenOnWithMap';
import { useMapCrashGuard } from '../../../hooks/useMapCrashGuard';
import { useMapPinch } from '../../../hooks/useMapPinch';
import { useRideTrail } from '../../../hooks/useRideTrail';
import { useI18n } from '../../../i18n/useI18n';
import { mapFailure } from '../../../map/mapCrashGuard';
import { RIDE_MAP_ZOOM } from '../../../map/mapStyle';
import { useMapsSwitch } from '../../../map/mapsSwitch';
import { lookFrom, riderPlace, type RideMapLook } from '../../../map/rideMapCamera';
import { AlpineButton } from '../../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { ALPINE_STATUS_ICONS, RIDE_STATUS_ICONS } from '../../../presentation/alpine/icons';
import { guardWith, type Guard } from '../../../ride/guard';
import { trailKm, type TrailPoint } from '../../../ride/rideTrail';
import { RIDE_MAP_ENABLED } from '../../../ride/rideViews';
import { NO_TRAVEL, readTravel } from '../../../ride/travelBearing';
import { crashCode, errorName } from '../../../services/appError';
import { ALPINE_DAY, ALPINE_NIGHT_RIDE } from '../../../theme/alpineIvory';
import { ALPINE_RIDE_SPEED_DAY, ALPINE_TODAY } from '../../../theme/alpineIvoryParts';
import { TurnMapsOn } from '../../MapsOff';
import { RIDE_FIELD_FACE } from '../alpine/RideField';
import { EDIT_HOLD_MS } from './RideGridField';
import { RideMapBoundary } from './RideMapBoundary';

/** With this much of the ride missing the line begins in its middle, after a new start of the app. */
const STARTED_KM = 0.1;

/** The names of the map sources lie over the map from here down. */
const SOURCES_DP = 48;

export interface RideMapFacts {
  accountId: number | null;
  rideId: string | null;
  /** `liveCoord` of the screen: the last recorded point. */
  coord: TrailPoint | null;
  gpsSignal: boolean;
  paused: boolean;
  distanceKm: number;
  /** The route being followed; not given in a version without that. */
  guideSegments?: readonly (readonly TrailPoint[])[];
}

/**
 * What the map of one ride keeps while it is not on the screen. Call it in a part that stays
 * mounted with the grid: the line, the way ridden, the chosen
 * zoom and look, and the notes closed by the rider live here.
 */
export function useRideMap({ accountId, rideId, coord, gpsSignal, paused, distanceKm, guideSegments }: RideMapFacts) {
  // A version without a map keeps no line.
  const at = RIDE_MAP_ENABLED ? coord : null;
  const { position, segments, gapped, recorded: ofRecording } = useRideTrail({ accountId, rideId, coord: at, gpsSignal, paused });

  /** The first value may be a point recorded before a crash; only another one shows recording. */
  const [first, setFirst] = useState<TrailPoint | null>(null);
  const [recorded, setRecorded] = useState(false);
  if (at && !first) setFirst(at);
  else if (at && first && !recorded && (at[0] !== first[0] || at[1] !== first[1])) setRecorded(true);

  /** Whether the line lacks the beginning of the ride; decided once for the line of each source. */
  const [begun, setBegun] = useState<{ ofRecording: boolean; late: boolean }>();
  if (segments.length > 0 && begun?.ofRecording !== ofRecording) {
    setBegun({ ofRecording, late: distanceKm - trailKm(segments) >= STARTED_KM });
  }

  const [travel, setTravel] = useState(NO_TRAVEL);
  const travelNow = readTravel(travel, segments.at(-1));
  if (travelNow !== travel) setTravel(travelNow);

  const [zoom, setZoom] = useState<number>(RIDE_MAP_ZOOM.near);
  const [look, setLook] = useState<RideMapLook>('navigation');
  const [closed, setClosed] = useState({ restart: false, gap: false });
  const note: 'restart' | 'gap' | null = begun?.late && !closed.restart ? 'restart' : gapped && !closed.gap ? 'gap' : null;

  return {
    rideId,
    paused,
    position,
    segments,
    guideSegments,
    recorded,
    travelDeg: travelNow.deg,
    zoom,
    setZoom,
    look,
    setLook,
    note,
    closeNote: () => note && setClosed((now) => ({ ...now, [note]: true })),
  };
}

export type RideMapShared = ReturnType<typeof useRideMap>;

function useOffline(guard: Guard) {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let stop: (() => void) | undefined;
    guard(() => {
      stop = NetInfo.addEventListener(
        guard((state: { isConnected: boolean | null; isInternetReachable: boolean | null }) =>
          setOffline(state.isConnected === false || state.isInternetReachable === false),
        ),
      );
    })();
    return () => guard(() => stop?.())();
  }, [guard]);
  return offline;
}

interface LiveMapProps {
  map: RideMapShared;
  position: TrailPoint;
  night: boolean;
  guard: Guard;
  onHeld?: (held: boolean) => void;
  editActions: Pick<React.ComponentProps<typeof View>, 'accessibilityActions' | 'onAccessibilityAction'>;
}

/** The map with what lies over it. Everything in it is inside the boundary of the map. */
function LiveMap({ map, position, night, guard, onHeld, editActions }: LiveMapProps) {
  const { t } = useI18n();
  const copy = t.rideMap;
  const offline = useOffline(guard);
  const [styleFailed, setStyleFailed] = useState(false);
  const loadFailed = useMemo(() => guard(setStyleFailed), [guard]);
  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  const face = night ? ALPINE_NIGHT_RIDE.speedFace : ALPINE_DAY.bgTop;
  const note = offline || styleFailed ? copy.offline : map.note === 'restart' ? copy.restart : map.note === 'gap' ? copy.gap : null;
  const closable = note !== null && note !== copy.offline;
  const { gesture, zoom, pinching } = useMapPinch({ chosen: map.zoom, onChosen: map.setZoom, onHeld, guard });
  const [height, setHeight] = useState(0);
  const [noteY, setNoteY] = useState<number | null>(null);
  const { bearing, pitch, share } = lookFrom(map.look, map.travelDeg);
  const freeTo = note !== null && noteY !== null ? noteY : height - SOURCES_DP;
  const camera = {
    bearing,
    pitch,
    height,
    riderY: height > 0 ? riderPlace(height, share, freeTo) : null,
    heading: map.travelDeg,
    instant: pinching,
  };
  // Loaded here, so the ride screen of a version without a map never asks for MapLibre. A module that
  // fails to load is a fatal error of the app, which the boundary of the map cannot stop: what protects
  // then is the marker, stored before this render, so the next start finds the map off.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { RideMapView } = require('../../RideMapView') as typeof import('../../RideMapView');

  return (
    <View testID="ride-map-live" onLayout={guard((e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height))} style={styles.live}>
      <GestureDetector gesture={gesture}>
        <View
          collapsable={false}
          accessible
          accessibilityLabel={t.rideLayout.fields.map}
          {...editActions}
          style={StyleSheet.absoluteFill}
        >
          <RideMapView
            userCoordinate={position}
            zoomLevel={zoom}
            routeSegments={map.segments}
            guideSegments={map.guideSegments}
            gestures={false}
            night={night}
            camera={camera}
            onLoadFailed={loadFailed}
            guard={guard}
          />
        </View>
      </GestureDetector>
      <Pressable
        testID="ride-map-look"
        accessibilityRole="button"
        accessibilityLabel={map.look === 'navigation' ? copy.lookNavigation : copy.lookAbove}
        accessibilityHint={copy.lookHint}
        onPress={guard(() => map.setLook(map.look === 'navigation' ? 'above' : 'navigation'))}
        style={[styles.look, { backgroundColor: face }]}
      >
        <View testID="ride-map-north" style={[styles.north, { transform: [{ rotate: `${-bearing}deg` }] }]}>
          <View style={[styles.needle, { borderBottomColor: ink }]} />
          <AlpineText color={ink} maxFontSizeMultiplier={1.1} style={styles.levelText}>
            {copy.north}
          </AlpineText>
        </View>
      </Pressable>
      <View style={[styles.levels, { backgroundColor: face }]}>
        {(['near', 'far'] as const).map((level) => {
          const on = zoom === RIDE_MAP_ZOOM[level];
          return (
            <Pressable
              key={level}
              testID={`ride-map-${level}`}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={guard(() => map.setZoom(RIDE_MAP_ZOOM[level]))}
              style={[styles.level, on ? { backgroundColor: ink } : null]}
            >
              <AlpineText color={on ? face : ink} maxFontSizeMultiplier={1.3} style={styles.levelText}>
                {level === 'near' ? copy.near : copy.far}
              </AlpineText>
            </Pressable>
          );
        })}
      </View>
      {note ? (
        <Pressable
          testID="ride-map-note"
          accessibilityRole={closable ? 'button' : 'text'}
          disabled={!closable}
          onPress={guard(() => map.closeNote())}
          onLayout={guard((e: LayoutChangeEvent) => setNoteY(e.nativeEvent.layout.y))}
          style={[styles.note, { backgroundColor: face }]}
        >
          <AlpineText color={ink} maxFontSizeMultiplier={1.5} style={styles.centred}>
            {note}
          </AlpineText>
        </Pressable>
      ) : null}
    </View>
  );
}

interface MessageProps {
  testID: string;
  night: boolean;
  icon?: ImageSourcePropType;
  title?: string;
  lines?: string[];
  children?: React.ReactNode;
  editActions: LiveMapProps['editActions'];
}

/** A state of the map in words, in the place of the map. A screen reader hears it as one sentence. */
function Message({ testID, night, icon, title, lines = [], children, editActions }: MessageProps) {
  const { fontScale = 1 } = useWindowDimensions();
  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  return (
    // With a large text the field scrolls, so the button stays reachable.
    <ScrollView nestedScrollEnabled contentContainerStyle={styles.message}>
      <View testID={testID} accessible accessibilityLabel={[title, ...lines].filter(Boolean).join('. ').replace(/\.\./g, '.')} {...editActions} style={styles.words}>
        {icon && fontScale <= 1 ? (
          <Image accessible={false} source={icon} style={[styles.icon, { tintColor: ink }]} />
        ) : null}
        {title ? (
          <AlpineText color={ink} style={styles.title}>
            {title}
          </AlpineText>
        ) : null}
        {lines.map((line) => (
          <AlpineText key={line} color={ink} style={styles.centred}>
            {line}
          </AlpineText>
        ))}
      </View>
      {children}
    </ScrollView>
  );
}

interface RideMapFieldProps {
  map: RideMapShared;
  width: number;
  night: boolean;
  /** The ride card is in front. */
  shown: boolean;
  /** This screen of the grid is the open one. */
  open: boolean;
  /** STOP was pressed. */
  stopping: boolean;
  /** The field was held, or a screen reader asked to change it. */
  onEdit?: () => void;
  /** Two fingers are on the map, and who is told about it. */
  held?: boolean;
  onHeld?: (held: boolean) => void;
}

export function RideMapField({ map, width, night, shown, open, stopping, onEdit, held = false, onHeld }: RideMapFieldProps) {
  const { t } = useI18n();
  const copy = t.rideMap;
  const { rideId, paused, position, recorded } = map;
  const mapsOn = useMapsSwitch((s) => s.on);
  const focused = useIsFocused();
  // All that `MapGate` asks for too, so the marker is stored only for a map that will be there.
  const wanted = mapsOn && focused && shown && open && !stopping && position !== null;
  const { mayMount, state, fail, allowAgain } = useMapCrashGuard(rideId, wanted);
  const onMapError = useMemo(
    () => (error: unknown) => {
      console.warn(`[RIDE] map off ${crashCode(error)}`, errorName(error));
      fail();
    },
    [fail],
  );
  const guard = useMemo(() => guardWith(onMapError), [onMapError]);
  // The field exists only in a ride that goes on. Without the map on it the screen sleeps as usual (P7b).
  useKeepScreenOnWithMap({ recording: rideId !== null, paused, stopping, mapVisible: mayMount && state === 'ready' });

  const editActions = {
    accessibilityActions: onEdit ? [{ name: 'edit', label: t.rideLayout.changeData }] : undefined,
    onAccessibilityAction: onEdit && guard(onEdit),
  };
  const message = { night, editActions };

  const afterFailure = () => {
    const failure = mapFailure();
    const forRide = state === 'off-for-ride';
    const again =
      paused && state === 'manual' && !stopping ? (
        <AlpineButton
          testID="ride-map-again"
          tone="ride"
          night={night}
          label={copy.again}
          onPress={guard(() => allowAgain(paused))}
        />
      ) : null;
    if (state === 'unavailable') {
      return <Message testID="ride-map-unavailable" {...message} icon={ALPINE_STATUS_ICONS.alert} title={copy.unavailable} lines={[copy.recording]} />;
    }
    // Of an earlier ride: neither "the app closed" nor anything about this recording would be true.
    if (failure && failure.rideId !== null && failure.rideId !== rideId) {
      return (
        <Message testID="ride-map-previous" {...message} icon={ALPINE_STATUS_ICONS.alert} lines={paused ? [copy.previous] : [copy.previous, copy.onPause]}>
          {again}
        </Message>
      );
    }
    if (failure?.closed) {
      const text = paused
        ? [copy.closedPaused, forRide ? copy.offForRide : copy.isOff]
        : !recorded
          ? [copy.closedResuming]
          : [copy.closedWorking, forRide ? copy.offForRide : `${copy.isOff} ${copy.onPause}`];
      return (
        <Message testID="ride-map-closed" {...message} icon={ALPINE_STATUS_ICONS.alert} lines={text}>
          {again}
        </Message>
      );
    }
    return (
      <Message
        testID="ride-map-failed"
        {...message}
        icon={ALPINE_STATUS_ICONS.alert}
        title={copy.failed}
        // After the second failure nothing turns it on in this ride, and the field says so.
        lines={
          forRide
            ? [...(paused ? [] : [copy.recording]), copy.offForRide]
            : paused
              ? []
              : [copy.recording, copy.onPause]
        }
      >
        {again}
      </Message>
    );
  };

  return (
    <Pressable
      testID={open ? 'ride-map' : undefined}
      accessible={false}
      focusable={false}
      delayLongPress={EDIT_HOLD_MS}
      // Two fingers that rest on the map ask for a zoom, not for the editor.
      onLongPress={onEdit && !held ? guard(onEdit) : undefined}
      style={[styles.field, night ? RIDE_FIELD_FACE.night : RIDE_FIELD_FACE.day, { width }]}
    >
      {!mapsOn ? (
        <Message testID="ride-map-off" {...message} title={t.maps.offTitle} lines={[t.maps.offBody]}>
          <TurnMapsOn night={night} guard={guard} />
        </Message>
      ) : state !== 'ready' ? (
        afterFailure()
      ) : position === null ? (
        <Message testID="ride-map-waiting" {...message} icon={RIDE_STATUS_ICONS['gps-searching']} title={copy.waiting} />
      ) : mayMount ? (
        <RideMapBoundary onError={onMapError}>
          <LiveMap map={map} position={position} night={night} guard={guard} onHeld={onHeld} editActions={editActions} />
        </RideMapBoundary>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { borderWidth: 2, borderRadius: ALPINE_RIDE_SPEED_DAY.radius, overflow: 'hidden' },
  live: { flex: 1 },
  levels: { position: 'absolute', top: 8, right: 8, borderRadius: 20, padding: 2, rowGap: 2 },
  level: {
    minWidth: 76,
    minHeight: 48,
    paddingHorizontal: 8,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelText: { fontWeight: '700' },
  look: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  north: { alignItems: 'center' },
  needle: {
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderBottomWidth: 9,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  // Above the names of the map sources, which have to stay visible.
  note: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 48,
    minHeight: 48,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    justifyContent: 'center',
  },
  message: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12 },
  words: { alignItems: 'center', gap: 6 },
  icon: { width: 32, height: 32 },
  title: { ...ALPINE_TODAY.heading, textAlign: 'center' },
  centred: { textAlign: 'center' },
});
