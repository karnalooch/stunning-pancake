import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { checkBattery, checkLocationNotRefused } from '../services/phoneRideChecks';

/** Does a phone setting threaten the recording? Checked again on return from the settings. */
export function useRideRisk(): 'location' | 'battery' | null {
  const [risk, setRisk] = useState<'location' | 'battery' | null>(null);

  useEffect(() => {
    let alive = true;
    const check = async () => {
      const [location, battery] = await Promise.all([checkLocationNotRefused(), checkBattery()]);
      if (alive) setRisk(location === 'bad' ? 'location' : battery === 'bad' ? 'battery' : null);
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
