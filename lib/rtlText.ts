import React from 'react';
import { I18nManager, Text, TextInput } from 'react-native';
// @ts-expect-error React Native has no types for this file.
import TextAncestor from 'react-native/Libraries/Text/TextAncestor';

/**
 * iPhone lines text up by the language of the phone, so Arabic stayed on the left side of a right-to-left page.
 * 'left' means "start" to React Native, which turns it around in a right-to-left layout. Nothing changes in other languages.
 */
export function alignTextToStart(components: any[] = [Text, TextInput], isRTL = I18nManager.isRTL) {
  if (!isRTL) return;
  for (const component of components) {
    const render = component?.render;
    if (typeof render !== 'function' || component.startAligned) continue;
    component.startAligned = true;
    component.render = (props: any, ref: any) => {
      const inside = React.useContext(TextAncestor as React.Context<boolean>);
      return render(inside ? props : { ...props, style: [{ textAlign: 'left' }, props.style] }, ref);
    };
  }
}

alignTextToStart();
