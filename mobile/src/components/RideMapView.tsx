import React, { useEffect, useMemo, useRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  type CameraRef,
  type StyleSpecification,
} from '@maplibre/maplibre-react-native';
import {
  DEFAULT_RIDE_MAP_ZOOM,
  RIDE_GUIDE_COLOR,
  RIDE_GUIDE_NIGHT_COLOR,
  RIDE_POSITION_COLOR,
  RIDE_POSITION_RING_COLOR,
  RIDE_ROUTE_CASING_COLOR,
  RIDE_ROUTE_COLOR,
  RIDE_ROUTE_END_COLOR,
  RIDE_ROUTE_NIGHT_CASING_COLOR,
  RIDE_ROUTE_NIGHT_COLOR,
  RIDE_ROUTE_START_COLOR,
  resolveRideMapStyle,
} from '../map/mapStyle';
import { RIDER_SIZE, cameraPadding, type RideMapCamera } from '../map/rideMapCamera';
import { APPROVED_ASSETS } from '../assets/approvedAssets';
import { MapGate } from './MapGate';
import { MapSourcesButton } from './MapSourcesButton';
import type { Guard } from '../ride/guard';

export interface RideMapViewProps {
  /** [longitude, latitude] — when provided, map centers on rider position. */
  userCoordinate?: [number, number] | null;
  zoomLevel?: number;
  cyclistState?: 'idle' | 'cruise' | 'attack' | 'victory';
  /** Optional route polyline for turn-by-turn phase 1. */
  routeCoordinates?: [number, number][];
  /** Hide the rider marker for historical route inspection. */
  showRiderMarker?: boolean;
  /** A dot where the saved route begins and where it ends. */
  showRouteEnds?: boolean;
  /** The line in segments, drawn instead of `routeCoordinates`; nothing joins two of them. */
  routeSegments?: readonly (readonly [number, number][])[];
  /**
   * The route the rider follows, under the line ridden. Give an empty list while it is not read:
   * a layer added later would be drawn on top. The camera does not look at it.
   */
  guideSegments?: readonly (readonly [number, number][])[];
  /** False: the map takes no touch, so a swipe over it reaches what is around it. */
  gestures?: boolean;
  night?: boolean;
  /**
   * How the map of the ride screen turns, leans and shows the rider. Without it the map is flat with
   * north up, and the marker does not turn.
   */
  camera?: RideMapCamera;
  /** True when the style could not be loaded, false once a map has loaded. */
  onLoadFailed?: (failed: boolean) => void;
  /** Around what a touch on the map's own button does, which no error boundary watches. */
  guard?: Guard;
}

/**
 * How far, in px, the library may move the line to draw fewer points. Its own 0.375 leaves
 * visible corners on a ride shown whole; this cannot be seen and still thins a long route.
 */
const ROUTE_TOLERANCE = 0.05;
const FALLBACK_CENTER: [number, number] = [21.01, 52.23];

export const RideMapView: React.FC<RideMapViewProps> = (props) => (
  <MapGate>
    <LibreRideMap {...props} />
  </MapGate>
);

const LibreRideMap: React.FC<RideMapViewProps> = ({
  userCoordinate,
  zoomLevel = DEFAULT_RIDE_MAP_ZOOM,
  cyclistState = 'cruise',
  routeCoordinates = [],
  showRiderMarker = true,
  showRouteEnds = false,
  routeSegments,
  guideSegments,
  gestures = true,
  night = false,
  camera,
  onLoadFailed,
  guard,
}) => {
  const cameraRef = useRef<CameraRef>(null);
  const center = userCoordinate ?? FALLBACK_CENTER;
  const turns = camera !== undefined;
  const mapStyle = useMemo<string | StyleSpecification>(
    () => resolveRideMapStyle(night, turns) as string | StyleSpecification,
    [night, turns],
  );
  const casingColor = night ? RIDE_ROUTE_NIGHT_CASING_COLOR : RIDE_ROUTE_CASING_COLOR;
  const routeGeoJson = useMemo(() => {
    // A segment of one point is no line.
    const lines = routeSegments
      ? routeSegments.filter((segment) => segment.length > 1)
      : routeCoordinates.length
        ? [routeCoordinates]
        : [];
    if (!lines.length) return null;
    return {
      type: 'FeatureCollection',
      features: lines.map((coordinates) => ({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates },
      })),
    } as unknown as GeoJSON.FeatureCollection;
  }, [routeCoordinates, routeSegments]);

  const guideGeoJson = useMemo(() => {
    if (!guideSegments) return null;
    return {
      type: 'FeatureCollection',
      features: guideSegments
        .filter((segment) => segment.length > 1)
        .map((coordinates) => ({
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates },
        })),
    } as unknown as GeoJSON.FeatureCollection;
  }, [guideSegments]);

  const endsGeoJson = useMemo(() => {
    if (!showRouteEnds || routeCoordinates.length < 2) return null;
    const dot = (coordinates: [number, number], color: string) => ({
      type: 'Feature',
      properties: { color },
      geometry: { type: 'Point', coordinates },
    });
    return {
      type: 'FeatureCollection',
      features: [
        dot(routeCoordinates[0]!, RIDE_ROUTE_START_COLOR),
        dot(routeCoordinates[routeCoordinates.length - 1]!, RIDE_ROUTE_END_COLOR),
      ],
    } as unknown as GeoJSON.FeatureCollection;
  }, [routeCoordinates, showRouteEnds]);

  const { bearing = 0, pitch = 0, instant = false } = camera ?? {};
  const { top, bottom } = cameraPadding(camera ?? { riderY: null, height: 0 });
  // Every move of a map that turns gives all of it: what is left out Android keeps from the move before.
  const stance = useMemo(
    () => (turns ? { bearing, pitch, padding: { top, bottom, left: 0, right: 0 } } : null),
    [turns, bearing, pitch, top, bottom],
  );
  useEffect(() => {
    cameraRef.current?.easeTo?.({
      center,
      zoom: zoomLevel,
      ...stance,
      duration: userCoordinate && !instant ? 300 : 0,
    });
  }, [center, zoomLevel, userCoordinate, stance, instant]);

  return (
    <View style={styles.wrap}>
      <View style={StyleSheet.absoluteFill} pointerEvents={gestures ? 'auto' : 'none'}>
        <Map
          style={StyleSheet.absoluteFill}
          mapStyle={mapStyle}
          logo={false}
          // `MapSourcesButton` takes its place.
          attribution={false}
          touchZoom={gestures}
          dragPan={gestures}
          doubleTapZoom={gestures}
          doubleTapHoldZoom={gestures}
          touchPitch={false}
          touchRotate={false}
          onDidFailLoadingMap={onLoadFailed && (() => onLoadFailed(true))}
          onDidFinishLoadingMap={onLoadFailed && (() => onLoadFailed(false))}
        >
          <Camera
            ref={cameraRef}
            initialViewState={{ center, zoom: zoomLevel, ...stance }}
          />
          {guideGeoJson ? (
            <GeoJSONSource id="guide-route" data={guideGeoJson} tolerance={ROUTE_TOLERANCE}>
              <Layer
                id="guide-route-line"
                type="line"
                source="guide-route"
                style={{
                  lineColor: night ? RIDE_GUIDE_NIGHT_COLOR : RIDE_GUIDE_COLOR,
                  lineWidth: 6,
                  lineCap: 'round',
                  lineJoin: 'round',
                  lineOpacity: 0.85,
                }}
              />
            </GeoJSONSource>
          ) : null}
          {routeGeoJson ? (
            <GeoJSONSource id="ride-route" data={routeGeoJson} tolerance={ROUTE_TOLERANCE}>
              <Layer
                id="ride-route-casing"
                type="line"
                source="ride-route"
                style={{
                  lineColor: casingColor,
                  lineWidth: 8,
                  lineCap: 'round',
                  lineJoin: 'round',
                  lineOpacity: 0.92,
                }}
              />
              <Layer
                id="ride-route-line"
                type="line"
                source="ride-route"
                style={{
                  lineColor: night ? RIDE_ROUTE_NIGHT_COLOR : RIDE_ROUTE_COLOR,
                  lineWidth: 4.5,
                  lineCap: 'round',
                  lineJoin: 'round',
                  lineOpacity: 1,
                }}
              />
            </GeoJSONSource>
          ) : null}
          {endsGeoJson ? (
            <GeoJSONSource id="ride-route-ends" data={endsGeoJson}>
              <Layer
                id="ride-route-ends-dots"
                type="circle"
                source="ride-route-ends"
                style={{
                  circleColor: ['get', 'color'],
                  circleRadius: 6,
                  circleStrokeColor: casingColor,
                  circleStrokeWidth: 2,
                }}
              />
            </GeoJSONSource>
          ) : null}
        </Map>
      </View>
      {userCoordinate && showRiderMarker && camera ? <Rider {...camera} /> : null}
      {userCoordinate && showRiderMarker && !camera && (
        <View style={styles.markerWrap} pointerEvents="none">
          <View style={styles.markerOffset}>
            <Image
              source={APPROVED_ASSETS.rideMarkerRider}
              resizeMode="contain"
              style={[styles.riderMarker, { opacity: cyclistState === 'attack' ? 1 : 0.96 }]}
              testID="ride-marker-rider-v1"
            />
          </View>
        </View>
      )}
      <MapSourcesButton night={night} guard={guard} />
    </View>
  );
};

/** The arrow shows the way the rider goes on the map as it is turned now; a dot claims no way. */
function Rider({ riderY, heading, bearing }: RideMapCamera) {
  return (
    <View
      style={riderY === null ? styles.markerWrap : [styles.rider, { top: riderY - RIDER_SIZE / 2 }]}
      pointerEvents="none"
    >
      {heading === null ? (
        <View testID="ride-marker-dot" style={styles.dot} />
      ) : (
        <Image
          source={APPROVED_ASSETS.rideMarkerRider}
          resizeMode="contain"
          style={[styles.riderMarker, { transform: [{ rotate: `${heading - bearing}deg` }] }]}
          testID="ride-marker-rider-v1"
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  markerWrap: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  markerOffset: { marginBottom: 24 },
  riderMarker: { width: RIDER_SIZE, height: RIDER_SIZE },
  rider: { position: 'absolute', left: 0, right: 0, height: RIDER_SIZE, alignItems: 'center', justifyContent: 'center' },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    borderColor: RIDE_POSITION_RING_COLOR,
    backgroundColor: RIDE_POSITION_COLOR,
  },
});
