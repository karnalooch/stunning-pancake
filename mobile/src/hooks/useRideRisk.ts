import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { checkBattery, checkLocationNotRefused, checkPreciseLocation } from '../services/phoneRideChecks';

export type RideRisk = 'location' | 'approximate' | 'battery';

/** Does a phone setting threaten the recording? Checked again on return from the settings. */
export function useRideRisk(): RideRisk | null {
  const [risk, setRisk] = useState<RideRisk | null>(null);

  useEffect(() => {
    let alive = true;
    const check = async () => {
      const [location, precise, battery] = await Promise.all([
        checkLocationNotRefused(),
        checkPreciseLocation(),
        checkBattery(),
      ]);
      if (!alive) return;
      setRisk(
        location === 'bad' ? 'location' : precise === 'bad' ? 'approximate' : battery === 'bad' ? 'battery' : null,
      );
    };
    void check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);

  return risk;
}
