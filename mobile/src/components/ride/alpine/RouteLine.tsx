import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { RIDE_ROUTE_CASING_COLOR, RIDE_ROUTE_COLOR } from '../../../map/mapStyle';
import { ALPINE_DAY, ALPINE_DAY_COMPONENT, ALPINE_RADIUS } from '../../../theme/alpineIvory';
import { alpineShadow } from '../../../presentation/alpine/styleHelpers';
import { routeOnTile } from '../../../utils/activityMetrics';

/** As on the board MAPA-JAZDA-01, `29`. */
const HEIGHT = 150;
const EDGE = 2;
const CASING = 9;
const LINE = 5;

/**
 * The route alone, without a map: drawn from the points the phone already has, with plain views,
 * so nothing is asked of the map provider.
 */
export function RouteLine({ route, width }: { route: [number, number][]; width: number }) {
  const parts = useMemo(
    () =>
      routeOnTile(route, width - 2 * EDGE, HEIGHT - 2 * EDGE).map(([[fromX, fromY], [x, y]]) => ({
        x: (fromX + x) / 2,
        y: (fromY + y) / 2,
        length: Math.hypot(x - fromX, y - fromY),
        angle: Math.atan2(y - fromY, x - fromX),
      })),
    [route, width],
  );
  const line = (thick: number, color: string) =>
    parts.map(({ x, y, length, angle }, i) => (
      <View
        key={`${thick}-${i}`}
        style={{
          position: 'absolute',
          left: x - (length + thick) / 2,
          top: y - thick / 2,
          // Longer by its thickness: the round ends of two parts make a round corner.
          width: length + thick,
          height: thick,
          borderRadius: thick / 2,
          backgroundColor: color,
          transform: [{ rotate: `${angle}rad` }],
        }}
      />
    ));
  return (
    <View testID="route-line" pointerEvents="none" style={styles.tile}>
      {line(CASING, RIDE_ROUTE_CASING_COLOR)}
      {line(LINE, RIDE_ROUTE_COLOR)}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    height: HEIGHT,
    borderWidth: EDGE,
    borderColor: ALPINE_DAY.edgeLight,
    borderRadius: ALPINE_RADIUS.tile,
    backgroundColor: '#efe8da',
    ...alpineShadow([ALPINE_DAY_COMPONENT.shadowE2]),
  },
});
