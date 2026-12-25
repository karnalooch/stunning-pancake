import React, { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useI18n } from '../../../i18n/useI18n';
import { SettingsNotice } from '../../../presentation/alpine/AppParts';
import { isLocationApproximate, isLocationSwitchedOff } from '../../../services/locationPermission';
import { checkLocationNotRefused, openAppSettings, openLocationSettings } from '../../../services/phoneRideChecks';

export type RideLocationProblem = 'services' | 'permission' | 'precise';

const IS_STILL: Record<RideLocationProblem, () => Promise<boolean>> = {
  services: isLocationSwitchedOff,
  permission: async () => (await checkLocationNotRefused()) === 'bad',
  precise: isLocationApproximate,
};

/** The route is not recorded because of a phone setting. Gone once the rider comes back with it changed. */
export function RideLocationNotice({ problem }: { problem: RideLocationProblem }) {
  const { gpsAlpine: copy, rideMessages } = useI18n().t;
  const [solved, setSolved] = useState(false);

  useEffect(() => {
    let alive = true;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void IS_STILL[problem]().then((still) => {
        if (alive) setSolved(!still);
      });
    });
    return () => {
      alive = false;
      subscription.remove();
    };
  }, [problem]);

  if (solved) return null;
  const words = {
    services: [rideMessages.resumeLocationOff, rideMessages.resumeLocationOffBody, copy.whereServices],
    permission: [copy.permissionTitle, copy.permissionBody, copy.whereLocation],
    precise: [copy.preciseTitle, copy.preciseBody, copy.whereLocation],
  }[problem];
  return (
    <SettingsNotice
      id={`ride-location-${problem}`}
      error
      title={words[0]!}
      body={words[1]!}
      where={words[2]!}
      open={problem === 'services' ? openLocationSettings : openAppSettings}
    />
  );
}
