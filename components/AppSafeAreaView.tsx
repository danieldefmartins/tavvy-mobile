/**
 * React Native's own SafeAreaView does nothing on Android, where pages now run
 * behind the status bar. iPhone keeps exactly the view it had. On Android the
 * tab bar already clears the bottom, so only windows of their own ask for it.
 */
import React from 'react';
import { Platform, SafeAreaView as PhoneSafeAreaView, ViewProps } from 'react-native';
import { Edge, SafeAreaView as InsetView } from 'react-native-safe-area-context';

const PAGE: Edge[] = ['top', 'left', 'right'];
export const WINDOW: Edge[] = ['top', 'left', 'right', 'bottom'];
export function SafeAreaView({ edges = PAGE, ...props }: ViewProps & { children?: React.ReactNode; edges?: Edge[] }) {
  return Platform.OS === 'ios' ? <PhoneSafeAreaView {...props} /> : <InsetView edges={edges} {...props} />;
}
