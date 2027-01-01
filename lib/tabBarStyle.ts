import { Platform } from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';

/**
 * Bottom tab bar style. Shared so a screen can hide the bar (e.g. photo menu) and restore exactly this.
 * Android's own bar at the bottom is thin (gestures) or tall (three buttons), so its real height is used there.
 */
export function tabBarStyle(isDark: boolean, bottomInset = initialWindowMetrics?.insets.bottom ?? 0) {
  const bottom = Platform.OS === 'android' ? Math.max(12, bottomInset + 4) : 20;
  return {
    backgroundColor: isDark ? '#111018' : '#F7F7FA',
    borderTopColor: 'transparent',
    borderTopWidth: 0,
    height: 65 + bottom,
    paddingBottom: bottom,
    paddingTop: 8,
  } as const;
}
