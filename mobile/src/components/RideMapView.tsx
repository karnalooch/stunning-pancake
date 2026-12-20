import React, { useEffect, useMemo, useRef } from 'react';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  type CameraRef,
  type MapRef,
  type StyleSpecification,
} from '@maplibre/maplibre-react-native';
import {
  DEFAULT_RIDE_MAP_ZOOM,
  RIDE_ROUTE_CASING_COLOR,
  RIDE_ROUTE_COLOR,
  RIDE_ROUTE_END_COLOR,
  RIDE_ROUTE_START_COLOR,
  resolveRideMapStyle,
} from '../map/mapStyle';
import { APPROVED_ASSETS } from '../assets/approvedAssets';
import { useI18n } from '../i18n/useI18n';
import { AlpineText } from '../presentation/alpine/AlpineText';
import { ALPINE_DAY } from '../theme/alpineIvory';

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
}

/** Opened when the map cannot show its own list of sources. */
const MAP_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';
/**
 * How far, in px, the library may move the line to draw fewer points. Its own 0.375 leaves
 * visible corners on a ride shown whole; this cannot be seen and still thins a long route.
 */
const ROUTE_TOLERANCE = 0.05;
const FALLBACK_CENTER: [number, number] = [21.01, 52.23];

export const RideMapView: React.FC<RideMapViewProps> = ({
  userCoordinate,
  zoomLevel = DEFAULT_RIDE_MAP_ZOOM,
  cyclistState = 'cruise',
  routeCoordinates = [],
  showRiderMarker = true,
  showRouteEnds = false,
}) => {
  const { t } = useI18n();
  const mapRef = useRef<MapRef>(null);
  const cameraRef = useRef<CameraRef>(null);
  const center = userCoordinate ?? FALLBACK_CENTER;
  const mapStyle = useMemo<string | StyleSpecification>(
    () => resolveRideMapStyle() as string | StyleSpecification,
    [],
  );
  const routeGeoJson = useMemo(() => {
    if (!routeCoordinates.length) return null;
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: routeCoordinates,
          },
        },
      ],
    } as unknown as GeoJSON.FeatureCollection;
  }, [routeCoordinates]);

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

  useEffect(() => {
    cameraRef.current?.easeTo?.({
      center,
      zoom: zoomLevel,
      duration: userCoordinate ? 300 : 0,
    });
  }, [center, zoomLevel, userCoordinate]);

  const showSources = async () => {
    try {
      await mapRef.current!.showAttribution();
    } catch {
      await Linking.openURL(MAP_COPYRIGHT_URL).catch(() => undefined);
    }
  };

  return (
    <View style={styles.wrap}>
      <Map
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        logo={false}
        // The map's own button is 21 dp wide; the one below opens the same list.
        attribution={false}
        touchZoom
        dragPan
        touchPitch={false}
        touchRotate={false}
      >
        <Camera
          ref={cameraRef}
          initialViewState={{ center, zoom: zoomLevel }}
        />
        {routeGeoJson ? (
          <GeoJSONSource id="ride-route" data={routeGeoJson} tolerance={ROUTE_TOLERANCE}>
            <Layer
              id="ride-route-casing"
              type="line"
              source="ride-route"
              style={{
                lineColor: RIDE_ROUTE_CASING_COLOR,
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
                lineColor: RIDE_ROUTE_COLOR,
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
                circleStrokeColor: RIDE_ROUTE_CASING_COLOR,
                circleStrokeWidth: 2,
              }}
            />
          </GeoJSONSource>
        ) : null}
      </Map>
      {userCoordinate && showRiderMarker && (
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
      <Pressable
        testID="map-sources"
        accessibilityRole="button"
        accessibilityLabel={t.appAlpine.mapSources}
        onPress={() => void showSources()}
        style={styles.sources}
      >
        <AlpineText variant="caption" maxFontSizeMultiplier={1.5} style={styles.sourcesLabel}>
          {t.appAlpine.mapSources}
        </AlpineText>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  markerWrap: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  markerOffset: { marginBottom: 24 },
  riderMarker: { width: 44, height: 44 },
  sources: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
  },
  sourcesLabel: {
    fontSize: 12.8,
    lineHeight: 12.8 * 1.35,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderTopLeftRadius: 10,
    backgroundColor: ALPINE_DAY.bgTop,
  },
});
