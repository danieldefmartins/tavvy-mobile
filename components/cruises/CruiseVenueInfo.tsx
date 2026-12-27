/** On the page of a restaurant, shop or show on a ship: which ship it is on. */
import React from 'react';
import { Alert, Linking, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { CruiseVenueContext } from '../../lib/cruises/venueContext';
import { useStepColors } from '../steps/StepScreen';

export default function CruiseVenueInfo({ context, onShip }: { context: CruiseVenueContext; onShip: () => void }) {
  const c = useStepColors(), copy = useReleaseCopy();
  return <View accessibilityLabel={copy('Onboard place information')} style={{ marginTop: 16, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20, gap: 6, backgroundColor: c.panel }}>
    <TouchableOpacity accessibilityRole="link" onPress={onShip} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}><Ionicons name="chevron-back" size={18} color={c.link} /><Text style={{ flex: 1, color: c.link, fontWeight: '700', fontSize: 17 }}>{context.ship_name}</Text></TouchableOpacity>
    <Text style={{ color: c.text, fontSize: 16, lineHeight: 23 }}>{[context.operator_name, context.deck_label, context.included === null ? '' : copy(context.included ? 'Included' : 'Additional charge')].filter(Boolean).join(' · ')}</Text>
    {!!context.availability_note && <Text style={{ color: c.text, fontSize: 16, lineHeight: 23 }}>{context.availability_note}</Text>}
    <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21 }}>{copy('These reviews describe this place on board. Whole-ship reviews are on the ship page.')}</Text>
    {!!context.official_url && <TouchableOpacity accessibilityRole="link" onPress={() => void Linking.openURL(context.official_url!).catch(() => Alert.alert(copy('Link unavailable'), copy('That link did not open. Please try again.')))} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: c.link, fontWeight: '700', fontSize: 17 }}>{copy('Official ship website ↗')}</Text></TouchableOpacity>}
  </View>;
}
