import { useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/** A tab stays mounted: coming back to it loads again what was loaded on the first opening. */
export function useRefreshOnFocus(refresh: () => unknown): void {
  const focusedBefore = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) void refresh();
      focusedBefore.current = true;
    }, [refresh]),
  );
}
