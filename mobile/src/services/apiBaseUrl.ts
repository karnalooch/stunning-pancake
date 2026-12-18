/**
 * The ONE place that reads the backend address (EXPO_PUBLIC_API_URL). Every client that
 * talks to the backend (apiClient, socialAuth, LlmCoachService) imports API_BASE_URL from
 * here, so the value the release probe describes is the value the clients use.
 * scripts/driving_apk_sources.py enforces this wiring; scripts/driving_apk_bundle.py then
 * checks the probe in the built Hermes bundle.
 */
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? '';

/** Release-proof probe: literal + inlined env folds to one Hermes string. */
export const API_ENDPOINT_ROLE_PROBE = '4velo-endpoint:api=' + process.env.EXPO_PUBLIC_API_URL;
