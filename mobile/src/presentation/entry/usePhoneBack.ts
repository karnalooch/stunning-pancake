import { useEffect } from 'react';
import { BackHandler } from 'react-native';

/** Before signing in there is no navigator: the phone's Back does what "Wróć" does. */
export function usePhoneBack(onBack: () => void): void {
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => back.remove();
  }, [onBack]);
}
