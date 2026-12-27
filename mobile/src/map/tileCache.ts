/**
 * The tiles MapLibre keeps on the phone. The package has one file for `import` and another for `require`;
 * loading both registers its native views twice, which is a fatal error of the app. So it is always imported.
 */
import { OfflineManager } from '@maplibre/maplibre-react-native';

export const clearTileCache = (): Promise<void> => OfflineManager.clearAmbientCache();
