/**
 * Brightness of the 4VELO window only (#704). Android keeps the override on the window: it needs
 * no permission, never changes the settings of the phone and dies with the process.
 *
 * The native module is optional on purpose: a build without it (an older APK that gets this code
 * over the internet) has no sun button, and nothing else of the ride screen changes. iOS is left
 * out, because there the same call changes the brightness of the whole phone.
 */
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

type Library = typeof import('expo-brightness');

function library(): Library | null {
  try {
    if (Platform.OS !== 'android' || !requireOptionalNativeModule('ExpoBrightness')) return null;
    // Only now: importing the library without its native part throws.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-brightness') as Library;
  } catch {
    return null;
  }
}

export const screenBrightness = {
  isAvailable: () => library() !== null,

  /**
   * How bright the phone is, 0 to 1, or null when that is not known. In the automatic mode Android
   * gives the rider's correction slider and not the level, so nothing is read then.
   */
  async read(): Promise<number | null> {
    const lib = library();
    if (!lib) return null;
    try {
      if ((await lib.getSystemBrightnessModeAsync()) !== lib.BrightnessMode.MANUAL) return null;
      const level = await lib.getBrightnessAsync();
      return level >= 0 && level <= 1 ? level : null;
    } catch {
      return null;
    }
  },

  async set(level: number): Promise<void> {
    await library()?.setBrightnessAsync(level);
  },

  /** Back to what the phone itself does. Never fails. */
  async restore(): Promise<void> {
    try {
      await library()?.restoreSystemBrightnessAsync();
    } catch {
      // Android drops the override anyway when the app leaves the screen.
    }
  },
};
