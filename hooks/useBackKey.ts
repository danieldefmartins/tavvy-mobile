import { useContext, useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';
import { NavigationContext } from '@react-navigation/native';

/**
 * Android's back key or back swipe does what the arrow on the page does. Without
 * this it would leave a page of several steps, or the whole app from the map.
 * Pass undefined when the page has nothing of its own to go back to.
 */
export function useBackKey(back?: () => void): void {
  const navigation = useContext(NavigationContext), latest = useRef(back), active = !!back;
  latest.current = back;
  useEffect(() => {
    if (Platform.OS !== 'android' || !active) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!latest.current || navigation?.isFocused() === false) return false;
      latest.current();
      return true;
    });
    return () => listener.remove();
  }, [active, navigation]);
}
