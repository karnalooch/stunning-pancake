import React from 'react';
import { useBatteryPct } from '../../../hooks/useBatteryPct';
import { useI18n } from '../../../i18n/useI18n';
import { rideClock, rideMinutes } from '../../../presentation/alpine/rideFormat';
import type { Guard } from '../../../ride/guard';
import type { FieldData } from '../../../ride/screenLayout';
import { NO_VALUE, type RideReading } from '../alpine/rideReading';
import { useClock } from '../alpine/RideStatus';
import { useRideSeconds } from '../alpine/useRideSeconds';

export interface FieldValue {
  value: string;
  unit?: string;
  /** Read aloud in place of the value. */
  spoken?: string;
  /** Why there is only a dash. */
  cause?: string;
}

interface RideValueProps {
  data: Exclude<FieldData, 'map'>;
  /** null: there is no ride, so there is nothing to measure. The hour and the battery still show. */
  reading: RideReading | null;
  elevationGainM: number;
  /** Somebody can see it: only then its timer runs. */
  shown: boolean;
  guard: Guard;
  children: (value: FieldValue) => React.ReactElement;
}

const UNITS: Partial<Record<FieldData, string>> = {
  speed: 'km/h',
  avgSpeed: 'km/h',
  distance: 'km',
  elevation: 'm',
};

/** The present value of one field, the same for the ride screen and its editor. */
export function RideValue(props: RideValueProps) {
  const { t } = useI18n();
  const { data, reading, elevationGainM, children } = props;
  if (data === 'clock') return <ClockValue {...props} />;
  if (data === 'battery') return <BatteryValue {...props} />;
  const unit = UNITS[data];
  if (!reading) return children({ value: NO_VALUE, unit, spoken: t.rideAlpine.noReading });
  switch (data) {
    case 'time':
      return <TimeValue {...props} reading={reading} />;
    case 'distance':
      return children({ value: reading.distance, unit });
    case 'elevation':
      return children({ value: reading.measured ? String(Math.round(elevationGainM)) : NO_VALUE, unit });
    case 'avgSpeed':
      return children(
        reading.noAverage
          ? { value: reading.average, spoken: t.rideGap.noAverage, cause: t.rideGap.noAverageShort }
          : { value: reading.average, unit },
      );
    default:
      return children({ value: reading.speed, unit, spoken: reading.speedSpoken });
  }
}

function TimeValue({ reading: { elapsedS, measuring }, shown, guard, children }: RideValueProps & { reading: RideReading }) {
  const seconds = useRideSeconds(elapsedS, measuring, shown, guard);
  const value = rideClock(seconds);
  return children({ value, spoken: measuring ? rideMinutes(seconds) : value });
}

function ClockValue({ shown, guard, children }: RideValueProps) {
  return children({ value: useClock(shown, guard) });
}

function BatteryValue({ shown, guard, children }: RideValueProps) {
  const pct = useBatteryPct(shown, guard);
  return children({ value: pct == null ? NO_VALUE : String(Math.round(pct)), unit: '%' });
}
