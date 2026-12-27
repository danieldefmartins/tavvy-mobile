/** Everything Tavvy can do, in one place. Same as the website. */
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import ReviewWishlistCard from '../components/ReviewWishlistCard';
import { useStepColors } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useUnreadMessagesContext } from '../contexts/UnreadMessagesContext';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { TOOL_DETAILS, TOOL_GROUPS, toolMatches } from '../lib/toolDirectory';

/** Icon, screen, and whether the person must be signed in first. */
const TOOLS: Record<string, [string, string, boolean?]> = {
  'food-menu': ['restaurant', 'FoodMenu'], universes: ['planet', 'UniverseDiscovery'], rides: ['rocket', 'RidesBrowse'], cities: ['business', 'CitiesBrowse'],
  cruises: ['boat', 'Cruises'], 'rv-camping': ['bonfire', 'RVCampingBrowse'], atlas: ['book', 'AtlasMain'], onthego: ['car', 'OnTheGo'],
  happening: ['calendar', 'HappeningNow'], experiences: ['map', 'ExperiencePaths'], pros: ['construct', 'Pros'], messages: ['chatbubble', 'ProsMessages', true],
  ecard: ['card', 'ECardHub', true], wallet: ['wallet', 'Wallet'], saved: ['bookmark', 'SavedMain', true], account: ['person', 'ProfileMain', true],
  settings: ['settings', 'Settings'],
};
export default function AppsScreen() {
  const copy = useReleaseCopy(), navigation = useNavigation<any>(), { user } = useAuth(), { unreadCount } = useUnreadMessagesContext(), c = useStepColors(), insets = useSafeAreaInsets(), { width } = useWindowDimensions();
  const [query, setQuery] = useState('');
  const columns = width >= 700 ? 4 : 2, tile = (Math.min(width, 900) - 40 - 11 * (columns - 1)) / columns;
  const found = Object.keys(TOOLS).filter(id => toolMatches(id, query, copy(TOOL_DETAILS[id].name), copy(TOOL_DETAILS[id].description)));
  const open = (id: string) => { const [, screen, signIn] = TOOLS[id]; if (signIn && !user) navigation.navigate('Login'); else if (screen === 'Pros') navigation.getParent()?.navigate('Pros'); else navigation.navigate(screen); };
  return <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: insets.bottom + 110, width: '100%', maxWidth: 900, alignSelf: 'center' }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
    <Text accessibilityRole="header" style={[s.title, { color: c.text }]}>{copy('Everything in Tavvy')}</Text>
    <View style={[s.search, { backgroundColor: c.panel }]}><Ionicons name="search" size={20} color={c.muted} /><TextInput accessibilityLabel={copy('Search the tools')} placeholder={copy('Food, places, people and more')} placeholderTextColor={c.muted} value={query} onChangeText={setQuery} style={{ flex: 1, height: 52, fontSize: 17, color: c.text }} />{query ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Clear')} onPress={() => setQuery('')} style={s.clear}><Ionicons name="close" size={21} color={c.muted} /></TouchableOpacity> : null}</View>
    {TOOL_GROUPS.map(group => {
      const items = found.filter(id => TOOL_DETAILS[id].group === group.id); if (!items.length) return null;
      return <View key={group.id} style={{ marginTop: 32 }}><Text accessibilityRole="header" style={[s.group, { color: c.text }]}>{copy(group.title)}</Text><View style={s.tiles}>{items.map(id => <TouchableOpacity key={id} accessibilityRole="button" onPress={() => open(id)} style={[s.tile, { width: tile, backgroundColor: c.panel }]}><View style={{ marginBottom: 14, alignSelf: 'flex-start' }}><Ionicons name={TOOLS[id][0] as any} size={26} color={c.link} />{id === 'messages' && unreadCount > 0 ? <View accessibilityLabel={copy('New messages')} style={[s.dot, { backgroundColor: c.accent, borderColor: c.panel }]} /> : null}</View><Text style={{ fontSize: 17, lineHeight: 22, fontWeight: '600', color: c.text }}>{copy(TOOL_DETAILS[id].name)}</Text><Text style={{ fontSize: 15, lineHeight: 20, color: c.muted, marginTop: 3 }}>{copy(TOOL_DETAILS[id].description)}</Text></TouchableOpacity>)}</View></View>;
    })}
    {!found.length ? <Text accessibilityLiveRegion="polite" style={{ fontSize: 17, color: c.muted, marginTop: 24 }}>{copy('Nothing matches that. Try another word.')}</Text> : null}
    {!query.trim() ? <ReviewWishlistCard /> : null}
    {!query.trim() ? <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('HelpSupport')} style={s.help}><Text style={{ color: c.link, fontSize: 17, fontWeight: '600' }}>{copy('Get help')}</Text></TouchableOpacity> : null}
  </ScrollView>;
}
const s = StyleSheet.create({
  title: { fontSize: 30, lineHeight: 35, fontWeight: '700', letterSpacing: -0.8, marginBottom: 20 }, search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, paddingLeft: 16, paddingRight: 4 }, clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  group: { fontSize: 21, fontWeight: '700', letterSpacing: -0.4, marginBottom: 13 }, tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 11 }, tile: { minHeight: 128, borderRadius: 20, padding: 16, paddingTop: 18 }, dot: { position: 'absolute', top: -3, right: -5, width: 13, height: 13, borderRadius: 7, borderWidth: 2 }, help: { minHeight: 52, justifyContent: 'center', alignItems: 'center', marginTop: 14 },
});
