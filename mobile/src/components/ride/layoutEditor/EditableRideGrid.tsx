/**
 * The fields of a ride with the way into their editor (#719, P4): a field held for 0.6 s, or
 * "Change data" of a screen reader, on pause and while standing. Whether the ride moves is asked
 * here and not higher, so the answer never redraws the buttons of the ride.
 */
import React, { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useRideMotion } from '../../../hooks/useRideMotion';
import { useI18n } from '../../../i18n/useI18n';
import { showLayoutNotice } from '../../../ride/layoutNotice';
import { crashCode, errorName } from '../../../services/appError';
import { RideGrid, type RideGridProps } from '../grid/RideGrid';
import { RideGridBoundary } from '../grid/RideGridBoundary';
import { useRideMap, type RideMapFacts } from '../grid/RideMapField';
import { RideLayoutEditor } from './RideLayoutEditor';

interface EditableRideGridProps extends Omit<RideGridProps, 'onEdit' | 'openAt' | 'map' | 'stopping'> {
  ride: Parameters<typeof useRideMotion>[0];
  /** What the map needs beyond the ride: the account and the position on the screen. */
  position: Pick<RideMapFacts, 'accountId' | 'coord' | 'gpsSignal' | 'guideSegments'>;
  /** STOP was pressed: nothing opens until its result. */
  stopping: boolean;
  editing: boolean;
  onEditing: (editing: boolean) => void;
  /** Scrolls with the fields while they are edited, under everything of the editor. */
  footer?: React.ReactNode;
}

export function EditableRideGrid({ ride, position, stopping, editing, onEditing, footer, ...grid }: EditableRideGridProps) {
  const { t } = useI18n();
  const copy = t.rideLayout;
  const { motion, rideId } = useRideMotion(ride, grid.visible);
  const still = ride.ridePaused ? 'paused' : motion;
  // Here, above the grid: the line goes on while the editor covers it.
  const map = useRideMap({ ...position, rideId: ride.rideId, paused: ride.ridePaused, distanceKm: ride.liveDistanceKm });
  /** The screen on which a field was held; the grid comes back on it. */
  const [screen, setScreen] = useState<number>();

  const close = (message?: string) => {
    if (message) showLayoutNotice(rideId, message);
    // Without a message a screen reader is told where the rider is now.
    else AccessibilityInfo.announceForAccessibility(t.rideAlpine.title);
    onEditing(false);
  };
  const failed = (error: unknown) => {
    console.warn(`[RIDE] layout editor closed ${crashCode(error)}`, errorName(error));
    close(copy.editorFailed);
  };
  const edit = (page: number) => {
    if (still === 'moving') {
      showLayoutNotice(rideId, copy.notWhileMoving);
      return;
    }
    setScreen(page);
    onEditing(true);
  };

  if (!editing) {
    return <RideGrid {...grid} map={map} stopping={stopping} openAt={screen} onEdit={stopping ? undefined : edit} />;
  }
  return (
    <RideGridBoundary fallback={null} onError={failed}>
      <RideLayoutEditor
        embedded
        firstScreen={screen}
        ride={still}
        rideId={rideId}
        reading={grid.reading}
        elevationGainM={grid.elevationGainM}
        night={grid.night}
        shown={grid.visible}
        footer={footer}
        onClose={close}
        onError={failed}
      />
    </RideGridBoundary>
  );
}
