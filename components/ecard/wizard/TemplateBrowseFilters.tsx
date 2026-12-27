/** One row of taps: the kind of card, plus a switch for free designs only. */
import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { BROWSE_CATEGORIES, BrowsePlan } from '../../../lib/ecard/templateSelection';
import { useReleaseCopy } from '../../../hooks/useReleaseCopy';
import { ecardColors } from '../shared-theme';
const SHORT: Record<string, string> = { 'business-services': 'Business', 'personal-creators': 'Personal', 'food-mobile': 'Food', 'real-estate': 'Real estate', 'faith-community': 'Community', 'politics-public-service': 'Campaign' };
export default function TemplateBrowseFilters({ category, plan, showPlan = true, onChange, isDark }: { category: string; plan: BrowsePlan; showPlan?: boolean; onChange: (category: string, plan: BrowsePlan) => void; isDark: boolean }) {
  const copy = useReleaseCopy(), c = ecardColors(isDark);
  const chip = (id: string, label: string, selected: boolean, action: () => void) => <TouchableOpacity key={id} accessibilityRole="button" accessibilityState={{ selected }} onPress={action} style={[styles.chip, { backgroundColor: selected ? c.text : c.panel }]}><Text style={[styles.text, { color: selected ? c.panel : c.text }]}>{copy(label)}</Text></TouchableOpacity>;
  return <ScrollView horizontal style={styles.root} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityLabel={copy('Kind of card')}>
    {showPlan && chip('free', 'Free only', plan === 'free', () => onChange(category, plan === 'free' ? 'all' : 'free'))}
    {BROWSE_CATEGORIES.map(item => chip(item.id, SHORT[item.id] || item.label, category === item.id, () => onChange(item.id, plan)))}
  </ScrollView>;
}
const styles = StyleSheet.create({ root: { flexGrow: 0 }, row: { gap: 8, paddingHorizontal: 20, paddingVertical: 4 }, chip: { minHeight: 44, borderRadius: 22, paddingHorizontal: 17, justifyContent: 'center' }, text: { fontSize: 15, fontWeight: '600' } });
