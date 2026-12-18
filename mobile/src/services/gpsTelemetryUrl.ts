/** Shared telemetry service base URL (HTTP + WS). */

export const TELEMETRY_URL = process.env.EXPO_PUBLIC_TELEMETRY_URL ?? '';

/** Release-proof probe (scripts/driving_apk_bundle.py): binds the endpoint this client uses to its role (literal + inlined env
 * folds to one Hermes string). */
export const TELEMETRY_ENDPOINT_ROLE_PROBE =
  '4velo-endpoint:telemetry=' + process.env.EXPO_PUBLIC_TELEMETRY_URL;
