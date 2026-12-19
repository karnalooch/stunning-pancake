/**
 * Which look the app has: ALPINE IVORY, always (#479).
 *
 * The old screens stay in the code until the first good ride in the new look and can
 * be reached only by a build made with `EXPO_PUBLIC_OLD_LOOK=true`. A look chosen
 * earlier in Settings and stored on the phone (`presentation-mode`) is no longer read.
 * The variable is named in full because Metro writes its value into the bundle.
 */
import { create } from 'zustand';

export type Presentation = 'legacy' | 'alpine';

export const usePresentation = create<{ presentation: Presentation }>(() => ({
  presentation: process.env.EXPO_PUBLIC_OLD_LOOK === 'true' ? 'legacy' : 'alpine',
}));
