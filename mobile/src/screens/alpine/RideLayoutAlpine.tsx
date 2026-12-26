import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { rideReading, type RideFacts } from '../../components/ride/alpine/rideReading';
import { RideGridBoundary } from '../../components/ride/grid/RideGridBoundary';
import { RideLayoutEditor } from '../../components/ride/layoutEditor/RideLayoutEditor';
import { useI18n } from '../../i18n/useI18n';
import { showLayoutNotice } from '../../ride/layoutNotice';
import { crashCode, errorName } from '../../services/appError';
import { ALPINE_DAY, ALPINE_NIGHT_RIDE } from '../../theme/alpineIvory';

interface RideLayoutAlpineProps extends RideFacts {
  isRecording: boolean;
  rideId: string | null;
  elevationGainM: number;
  /** Only when the way here began on the ride screen. */
  night: boolean;
  onBack: () => void;
  /** To the ride screen, over everything that was opened from it. */
  onRide: () => void;
}

/**
 * The layout editor opened from Settings, before a ride or on pause (#719, P4). It reads the ride and
 * changes nothing of it. A ride that goes on, is being ended or is over closes it.
 */
export function RideLayoutAlpine({ isRecording, rideId, elevationGainM, night, onBack, onRide, ...facts }: RideLayoutAlpineProps) {
  const { t, locale } = useI18n();
  const shown = useIsFocused();
  const { isPaused, isStopping } = facts;
  const riding = isRecording || isPaused;
  const [opened] = useState({ rideId, riding });
  // Nothing is asked or saved then, as on the ride screen.
  const over = isStopping || (opened.riding && (!riding || rideId !== opened.rideId));
  useEffect(() => {
    if (over && shown) onRide();
  }, [over, shown, onRide]);

  const close = (message?: string) => {
    if (message) showLayoutNotice(rideId, message);
    if (message && riding) onRide();
    else onBack();
  };
  const failed = (error: unknown) => {
    console.warn(`[RIDE] layout editor closed ${crashCode(error)}`, errorName(error));
    close(t.rideLayout.editorFailed);
  };
  return (
    // The colour of the screen stays while the closed editor slides away.
    <View testID="ride-layout-screen" style={{ flex: 1, backgroundColor: night ? ALPINE_NIGHT_RIDE.screenFace.colors[0] : ALPINE_DAY.bgTop }}>
      {over ? null : (
        <RideGridBoundary fallback={null} onError={failed}>
          <RideLayoutEditor
            // Riding, standing or not: from here it is only for before a ride and for a pause.
            ride={isPaused ? 'paused' : isRecording ? 'moving' : 'none'}
            rideId={rideId}
            reading={riding ? rideReading(facts, { t, locale }) : null}
            elevationGainM={elevationGainM}
            night={night}
            shown={shown}
            onClose={close}
            onError={failed}
          />
        </RideGridBoundary>
      )}
    </View>
  );
}
