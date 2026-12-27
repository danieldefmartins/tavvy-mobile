/** One place in a list: picture, name, one line, and room for a button. */
import React from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useStepColors } from './steps/StepScreen';
export default function PlaceRow({ name, line, note, photo, onPress, action }: { name: string; line?: string; note?: string; photo?: string | null; onPress: () => void; action?: { icon: any; label: string; onPress: () => void } }) {
  const c = useStepColors();
  return <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 18, backgroundColor: c.panel, marginBottom: 9 }}>
    <TouchableOpacity accessibilityRole="button" onPress={onPress} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12 }}><View style={{ width: 56, height: 56, borderRadius: 14, overflow: 'hidden', backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}>{photo ? <Image source={{ uri: photo }} style={{ width: 56, height: 56 }} /> : <Ionicons name="location-outline" size={24} color={c.link} />}</View><View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17, lineHeight: 22, fontWeight: '700' }}>{name}</Text>{!!line && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21, marginTop: 2 }}>{line}</Text>}{!!note && <Text numberOfLines={3} style={{ color: c.text, fontSize: 15, lineHeight: 21, marginTop: 4 }}>{note}</Text>}</View></TouchableOpacity>
    {action && <TouchableOpacity accessibilityRole="button" accessibilityLabel={action.label} onPress={action.onPress} style={{ width: 48, height: 56, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={action.icon} size={22} color={c.link} /></TouchableOpacity>}
  </View>;
}
/** "Removed. Undo" */
export function UndoBar({ text, undo, onUndo }: { text: string; undo: string; onUndo: () => void }) { const c = useStepColors(); return <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, backgroundColor: c.panel, paddingHorizontal: 16, paddingVertical: 6, marginTop: 10 }}><Text style={{ flex: 1, color: c.text, fontSize: 16 }}>{text}</Text><TouchableOpacity accessibilityRole="button" onPress={onUndo} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: c.link, fontSize: 17, fontWeight: '700' }}>{undo}</Text></TouchableOpacity></View>; }
