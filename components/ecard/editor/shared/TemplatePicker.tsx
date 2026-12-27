/** Pictures of the real card in every design. The owner's own card changes above as they choose. */
import React, { useEffect, useRef } from 'react';
import { FlatList, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TEMPLATES, Template } from '../../../../config/eCardTemplates';
import { TEMPLATE_CATEGORIES, canUseTemplate } from '../../../../lib/ecard/templateSelection';
import { useReleaseCopy } from '../../../../hooks/useReleaseCopy';
import { ecardColors } from '../../shared-theme';
import { designPicture } from '../../wizard/TemplateGallery';

const WIDTH = 124, STEP = WIDTH + 12;
interface TemplatePickerProps { selectedTemplateId: string | null; selectedSchemeId?: string | null; onSelect: (templateId: string) => void; isPro: boolean; isDark: boolean; filterCategory?: string }
export default function TemplatePicker({ selectedTemplateId, selectedSchemeId, onSelect, isPro, isDark, filterCategory }: TemplatePickerProps) {
  const copy = useReleaseCopy(), c = ecardColors(isDark), list = useRef<FlatList<Template>>(null);
  const designs = filterCategory ? TEMPLATES.filter(item => TEMPLATE_CATEGORIES[filterCategory]?.includes(item.id)) : TEMPLATES;
  const start = Math.max(0, designs.findIndex(item => item.id === selectedTemplateId));
  // Open on the design in use, with a glimpse of the one before it.
  useEffect(() => { const timer = setTimeout(() => list.current?.scrollToOffset({ offset: Math.max(0, start * STEP - 40), animated: false }), 0); return () => clearTimeout(timer); }, []);
  return <FlatList ref={list} horizontal data={designs} keyExtractor={item => item.id} showsHorizontalScrollIndicator={false} style={styles.root} contentContainerStyle={styles.list} getItemLayout={(_, index) => ({ length: STEP, offset: STEP * index, index })} extraData={`${selectedTemplateId}:${selectedSchemeId}:${isPro}:${isDark}`}
    renderItem={({ item }) => {
      const selected = item.id === selectedTemplateId, scheme = (selected && item.colorSchemes.find(option => option.id === selectedSchemeId)) || item.colorSchemes.find(option => canUseTemplate(item, option.id, isPro)) || item.colorSchemes[0];
      const locked = !selected && !canUseTemplate(item, scheme.id, isPro), plan = copy(item.isPremium ? 'Pro' : 'Free');
      return <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${copy(item.name)} · ${locked ? copy('Requires Pro') : plan}`} accessibilityState={{ selected, disabled: locked }} disabled={locked} onPress={() => onSelect(item.id)} style={styles.item}>
        <View style={[styles.frame, { borderColor: selected ? c.link : 'transparent' }]}><Image source={{ uri: designPicture(item.id, scheme.id) }} style={[styles.picture, locked && { opacity: 0.55 }]} />
          {(selected || locked) && <View style={[styles.mark, { backgroundColor: selected ? c.accent : '#17151C' }]}><Ionicons name={selected ? 'checkmark' : 'lock-closed'} size={13} color="#FFFFFF" /></View>}</View>
        <Text numberOfLines={1} style={[styles.name, { color: c.text }]}>{copy(item.name)}</Text><Text style={{ color: c.muted, fontSize: 13 }}>{plan}</Text>
      </TouchableOpacity>;
    }} />;
}
const styles = StyleSheet.create({
  root: { marginHorizontal: -20 }, list: { paddingHorizontal: 20, paddingBottom: 6 }, item: { width: WIDTH, marginRight: 12, alignItems: 'center', gap: 2 }, frame: { width: WIDTH, height: 262, borderRadius: 24, borderWidth: 3, padding: 3 }, picture: { flex: 1, width: '100%', borderRadius: 18, backgroundColor: '#E9E6EE' },
  mark: { position: 'absolute', top: 10, right: 10, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }, name: { fontSize: 14, fontWeight: '600', marginTop: 6 },
});
