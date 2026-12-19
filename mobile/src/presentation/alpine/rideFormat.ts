/** Ride time as both ride screens write it: 00:00:00. */
export function rideClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(total / 3600))}:${two(Math.floor((total % 3600) / 60))}:${two(total % 60)}`;
}

/** The same time in words for a screen reader: "1 h 5 min" in both languages. */
export function rideMinutes(seconds: number): string {
  const minutes = Math.max(0, Math.floor(seconds / 60));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** Average over the whole ride time, or null when nothing was measured yet. */
export function averageSpeedKmh(distanceKm: number, seconds: number): number | null {
  return seconds > 0 ? (distanceKm / seconds) * 3600 : null;
}
