import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView as NativeKeyboardAvoidingView, KeyboardAvoidingViewProps, Platform, View } from 'react-native';
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * Keeps a page above the keyboard. React Native's own version measures wrong when
 * the app draws behind the system bars (always so from Android 16): it left a gap
 * above the keyboard and did not give all the space back afterwards.
 */
function AndroidKeyboardSpace({ behavior: _behavior, keyboardVerticalOffset = 0, contentContainerStyle: _content, enabled = true, style, children, onLayout, ...rest }: KeyboardAvoidingViewProps) {
  const view = useRef<View>(null), keyboard = useRef(0), [space, setSpace] = useState(0);
  const frame = useSafeAreaFrame(), insets = useSafeAreaInsets(), edge = useRef(0);
  edge.current = frame.height - insets.bottom;
  const measure = useCallback(() => {
    if (!keyboard.current) { setSpace(0); return; }
    view.current?.measure((_x, _y, _width, height, _pageX, pageY) => {
      if (!keyboard.current || height === undefined) return;
      const next = Math.max(0, Math.round(pageY + height - (edge.current - keyboard.current) + keyboardVerticalOffset));
      setSpace(now => Math.abs(now - next) < 2 ? now : next);
    });
  }, [keyboardVerticalOffset]);
  useEffect(() => {
    const open = Keyboard.addListener('keyboardDidShow', event => { keyboard.current = event.endCoordinates.height; measure(); });
    const shut = Keyboard.addListener('keyboardDidHide', () => { keyboard.current = 0; setSpace(0); });
    return () => { open.remove(); shut.remove(); };
  }, [measure]);
  return <View ref={view} collapsable={false} {...rest} onLayout={event => { onLayout?.(event); measure(); }} style={[style, enabled && space > 0 ? { paddingBottom: space } : null]}>{children}</View>;
}

export const KeyboardAvoidingView = (Platform.OS === 'android' ? AndroidKeyboardSpace : NativeKeyboardAvoidingView) as React.ComponentType<KeyboardAvoidingViewProps>;
