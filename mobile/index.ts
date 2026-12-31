import 'react-native-gesture-handler';
import './src/security/installRedaction';
// ─── CRITICAL: Unistyles must be configured before ANY other UI import ───────
// ES module dependencies are evaluated before App's dependency tree. Keep the
// privacy redaction bootstrap and Unistyles setup ahead of App imports so both
// contracts are active before services/screens initialise.
import './src/theme/unistylesSetup';
// Defined before anything else runs: Android may start the app only for this task.
import './src/services/rideDeliveryTask';
// After it: the location task has to be there first. Does nothing while the feature is off (#933).
import './src/services/routeGuideBehind';
// Also here: the line of the ride has to grow in an app that Android brought back without a screen (#964).
import './src/services/recordedTrail';

// After the location task as well. Does nothing until a fatal error comes in a ride (#973).
import { installCrashReload } from './src/services/crashReload';
import { noteCodeReady } from './src/bootstrap/startMarks';

import { registerRootComponent } from 'expo';

import App from './App';
import { startAppUpdates } from './src/updates/appUpdate';
import { withAppUpdates } from './src/updates/withAppUpdates';
import { clearGpxExports } from './src/services/gpxExport';
import { runE2eGpsLostKeyHarnessIfEnabled } from './src/bootstrap/e2eGpsLostKeyHarness';
import { runE2eGpsBackgroundHarnessIfEnabled } from './src/bootstrap/e2eGpsBackgroundHarness';

if (!__DEV__) installCrashReload();

// Runtime-proof harnesses must not depend on a React commit. A render-time
// failure elsewhere in AppContent would otherwise prevent a storage-only E2E
// proof from running at all. The harness is a no-op unless the DEV-only,
// production-blocked destructive confirmation token is present.
void runE2eGpsLostKeyHarnessIfEnabled().catch((error) => {
  console.warn('[E2E GPS LOST KEY] FAILED', error);
});

void runE2eGpsBackgroundHarnessIfEnabled().catch((error) => {
  console.warn('[E2E GPS BG] FAILED', error);
});

// Coordinates of a ride shared before do not stay on the phone.
clearGpxExports();

// Next to the app, not inside it: a fix that breaks the screens can still be replaced (#560).
// Whatever goes wrong there, the app itself must start.
try {
  startAppUpdates();
} catch (error) {
  console.warn('[UPDATE] not started', error instanceof Error ? error.name : 'unknown');
}

registerRootComponent(withAppUpdates(App));
noteCodeReady();
