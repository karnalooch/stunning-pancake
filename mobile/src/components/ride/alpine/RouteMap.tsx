import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../../../i18n/useI18n';
import { useMapsSwitch } from '../../../map/mapsSwitch';
import { useRideHoldsMaps } from '../../../map/useRideHoldsMaps';
import { AlpineText } from '../../../presentation/alpine/AlpineText';
import { ALPINE_RADIUS } from '../../../theme/alpineIvory';
import { ALPINE_SCREEN_PADDING } from '../../../theme/alpineIvoryParts';
import { useEntryLayout } from '../../../presentation/entry/parts';
import { fitRoute } from '../../../utils/activityMetrics';
import { TurnMapsOn } from '../../MapsOff';
import { RideMapView } from '../../RideMapView';
import { RouteLine } from './RouteLine';

/**
 * The whole route of a saved ride, as wide as the content of an `AlpineScreen`. With the maps
 * off only its line, and under it the reason and the button (MAPA-JAZDA-01, `29`, `30`). During
 * a ride also only the line, and when the map comes back.
 */
export function RouteMap({
  route,
  height,
  testID,
  showEnds = false,
}: {
  /** At least two points. */
  route: [number, number][];
  height: number;
  testID: string;
  /** A dot where the ride begins and where it ends. */
  showEnds?: boolean;
}) {
  const { t } = useI18n();
  const mapsOn = useMapsSwitch((s) => s.on);
  const rideHolds = useRideHoldsMaps();
  const { column } = useEntryLayout();
  const width = column * (1 - 2 * ALPINE_SCREEN_PADDING);
  // Kept as long as the route is the same: a new centre would move a map the rider has moved.
  const view = useMemo(() => fitRoute(route, width, height), [route, width, height]);
  if (!mapsOn || rideHolds) {
    return (
      <View testID={testID} style={styles.off}>
        <RouteLine route={route} width={width} />
        {/* With the maps off nothing comes back after the ride, so that is not said. */}
        <AlpineText>{mapsOn ? t.maps.afterRide : t.maps.offRoute}</AlpineText>
        {mapsOn ? null : <TurnMapsOn />}
      </View>
    );
  }
  return (
    <View style={[styles.map, { height }]} testID={testID}>
      <RideMapView
        userCoordinate={view.center}
        zoomLevel={view.zoom}
        routeCoordinates={route}
        showRiderMarker={false}
        showRouteEnds={showEnds}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  map: { borderRadius: ALPINE_RADIUS.tile, overflow: 'hidden' },
  off: { gap: 12, marginBottom: 12 },
});
