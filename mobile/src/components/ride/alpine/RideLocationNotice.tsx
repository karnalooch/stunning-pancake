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

/**
 * The problem, until the rider comes back with the setting changed. Kept above the notice, which
 * moves between the ride screen and the layout editor and must not come back once it is solved.
 */
export function useRideLocationProblem(problem: RideLocationProblem | null): RideLocationProblem | null {
  const [known, setKnown] = useState({ problem, solved: false });
  // During the render: the answer about another problem says nothing about this one.
  if (known.problem !== problem) setKnown({ problem, solved: false });

  useEffect(() => {
    if (!problem) return undefined;
    let alive = true;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void IS_STILL[problem]().then((still) => {
        if (alive) setKnown({ problem, solved: !still });
      });
    });
    return () => {
      alive = false;
      subscription.remove();
    };
  }, [problem]);

  return known.problem === problem && known.solved ? null : problem;
}

/** The route is not recorded because of a phone setting. */
export function RideLocationNotice({ problem }: { problem: RideLocationProblem }) {
  const { gpsAlpine: copy, rideMessages } = useI18n().t;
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
