import type { FeedbackDiagnostics } from '../../services/feedbackDiagnostics';
import type { MobileCatalog } from '../../i18n/useI18n';

/** A long code may go to the next line after "_", not in the middle of a word. */
const breakable = (code: string) => code.replace(/_/g, '_\u200B');

/** Every field of the diagnostics as the rider reads it: nothing is sent that is not here. */
export function feedbackLines(data: FeedbackDiagnostics, t: MobileCatalog, locale: string): string[] {
  const copy = t.feedback;
  const yesNo = (value: boolean) => (value ? copy.yes : copy.no);
  const when = (iso: string) =>
    new Date(iso).toLocaleString(locale === 'pl' ? 'pl-PL' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' });
  const describe: { [K in keyof Required<FeedbackDiagnostics>]: (value: Required<FeedbackDiagnostics>[K]) => string[] } = {
    app_version: (value) => [`${copy.appVersion}: ${value}`],
    build_number: (value) => [`${copy.buildNumber}: ${value}`],
    patch_number: (value) => [`${t.appAlpine.patch}: ${value}`],
    phone_model: (value) => [`${copy.phone}: ${value}`],
    android_version: (value) => [`Android: ${value}`],
    location_permission: (value) => [
      `${copy.location}: ${{ always: copy.always, while_using: copy.whileUsing, denied: copy.denied }[value]}`,
    ],
    precise_location: (value) => [`${copy.precise}: ${yesNo(value)}`],
    notifications_allowed: (value) => [`${copy.notifications}: ${yesNo(value)}`],
    battery_saving: (value) => [`${copy.batterySaving}: ${yesNo(value)}`],
    gps_accuracy_m: (value) => [`${copy.gpsAccuracy}: ${value}\u00A0m`],
    gps_age_s: (value) => [`${copy.gpsAge}: ${value}\u00A0s`],
    network: (value) => [
      `${copy.network}: ${{ wifi: 'Wi-Fi', cellular: copy.cellular, other: copy.otherNetwork, none: copy.noNetwork }[value]}`,
    ],
    upload_state: (value) => [
      `${copy.upload}: ${{ idle: copy.idle, waiting: copy.waiting, paused: copy.paused, overdue: copy.overdue }[value]}`,
    ],
    pending_points: (value) => [`${copy.points}: ${value}`],
    recent_errors: (value) => value.map(({ code, at }) => `${copy.error}: ${breakable(code)}, ${when(at)}`),
  };
  return (Object.keys(describe) as (keyof FeedbackDiagnostics)[]).flatMap((key) => {
    const value = data[key];
    return value === undefined ? [] : (describe[key] as (shown: typeof value) => string[])(value);
  });
}
