import { useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/** A tab stays mounted: coming back to it loads again what was loaded on the first opening. */
export function useRefreshOnFocus(refresh: () => unknown): void {
  const focusedBefore = useRef(false);
  // Only coming back may load: a new `refresh` on an open tab must not.
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  }, [refresh]);
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) void latest.current();
      focusedBefore.current = true;
    }, []),
  );
}
