/** Ride numbers as both ride screens write them: decimal comma in Polish, time as 00:00:00. */
export function rideDecimal(value: number, locale: string): string {
  const text = value.toFixed(1);
  return locale === 'pl' ? text.replace('.', ',') : text;
}

export function rideClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(total / 3600))}:${two(Math.floor((total % 3600) / 60))}:${two(total % 60)}`;
}

/** Average over the whole ride time, or null when nothing was measured yet. */
export function averageSpeedKmh(distanceKm: number, seconds: number): number | null {
  return seconds > 0 ? (distanceKm / seconds) * 3600 : null;
}
