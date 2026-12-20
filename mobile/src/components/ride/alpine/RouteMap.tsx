import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { ALPINE_RADIUS } from '../../../theme/alpineIvory';
import { ALPINE_SCREEN_PADDING } from '../../../theme/alpineIvoryParts';
import { useEntryLayout } from '../../../presentation/entry/parts';
import { fitRoute } from '../../../utils/activityMetrics';
import { RideMapView } from '../../RideMapView';

/** The whole route of a saved ride, as wide as the content of an `AlpineScreen`. */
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
  const { column } = useEntryLayout();
  const width = column * (1 - 2 * ALPINE_SCREEN_PADDING);
  // Kept as long as the route is the same: a new centre would move a map the rider has moved.
  const view = useMemo(() => fitRoute(route, width, height), [route, width, height]);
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
});
