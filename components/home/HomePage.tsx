/** Home: search first, then kinds, places near you, and the rest of Tavvy in pictures. Same as the website. */
import React, { useEffect, useState } from 'react';
import { Image, ImageSourcePropType, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import discovery from '../../config/discovery.json';
import { useThemeContext } from '../../contexts/ThemeContext';
import { useCatalogCopy } from '../../hooks/useCatalogCopy';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { categoryName } from '../../lib/categoryName';
import { formatPlaceDistance } from '../../lib/placeDistance';
import { categoryImageForPlace, realPlacePhotos } from '../../lib/placePreviewImage';
import { getCachedAppSettings } from '../../lib/settingsPreferences';
import { useStepColors } from '../steps/StepScreen';

const KINDS: [string, any][] = [['Restaurants', 'restaurant'], ['Cafes', 'cafe'], ['Bars', 'beer'], ['Hotels', 'bed'], ['Shopping', 'storefront'], ['Gas', 'car-sport']];
const WORLDS: [string, string, ImageSourcePropType][] = [
  ['universes', 'Universes', require('../../assets/features-v2/universes.jpg')], ['rides', 'Rides', require('../../assets/features-v2/rides.jpg')],
  ['cities', 'Cities', require('../../assets/features-v2/cities.jpg')], ['atlas', 'Atlas', require('../../assets/features-v2/atlas.jpg')],
  ['rv-camping', 'RV & Camping', require('../../assets/features-v2/rv-camping.jpg')], ['pros', 'Pros', require('../../assets/features-v2/pros.jpg')],
];
const ICON: Record<string, any> = { place: 'location', category: 'grid', address: 'map', recent: 'time' };
type Suggestion = { type: string; title: string; subtitle?: string };
type Props<S extends Suggestion> = {
  query: string; onQuery: (text: string) => void; onSearch: () => void; onClear: () => void; onFocus: () => void; onBlur: () => void; searching: boolean;
  suggestions: S[]; onSuggestion: (suggestion: S) => void; controls?: React.ReactNode;
  places: any[]; loading: boolean; located: boolean; onLocate: () => void; onPlace: (place: any) => void;
  onMap: () => void; onKind: (kind: string) => void; onWorld: (id: string) => void; onTools: () => void; onECard: () => void; onAdd: () => void; onHelp: () => void; stories?: React.ReactNode;
};
function Picture({ place, style }: { place: any; style: any }) {
  const copy = useReleaseCopy(), real = realPlacePhotos(place)[0], [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [real]);
  const own = !!real && !failed;
  return <View><Image source={{ uri: own ? real : 'https://tavvy.com' + categoryImageForPlace(place) }} onError={() => setFailed(true)} style={style} />{!own && <View style={s.badge}><Text style={{ color: '#fff', fontSize: 13 }}>{copy('Illustration')}</Text></View>}</View>;
}
export default function HomePage<S extends Suggestion>(p: Props<S>) {
  const copy = useReleaseCopy(), word = useCatalogCopy(), c = useStepColors(), { isDark } = useThemeContext(), insets = useSafeAreaInsets(), { width } = useWindowDimensions();
  const unit = getCachedAppSettings().distanceUnit === 'km' ? 'kilometers' : 'miles', columns = width >= 700 ? 3 : 2, page = Math.min(width, 900) - 40, tile = (page - 13 * (columns - 1)) / columns;
  const near = p.places.slice(0, 10);
  const heading = (text: string, action?: string, press?: () => void) => <View style={s.head}><Text accessibilityRole="header" style={[s.h2, { color: c.text }]}>{text}</Text>{!!action && <TouchableOpacity accessibilityRole="button" onPress={press} style={s.link}><Text style={{ color: c.link, fontSize: 16, fontWeight: '600' }}>{action}</Text></TouchableOpacity>}</View>;
  const row = (icon: any, title: string, detail: string, press: () => void) => <TouchableOpacity accessibilityRole="button" onPress={press} style={[s.row, { backgroundColor: c.panel }]}><Ionicons name={icon} size={24} color={c.link} /><View style={{ flex: 1 }}><Text style={[s.name, { color: c.text }]}>{title}</Text><Text style={[s.small, { color: c.muted }]}>{detail}</Text></View><Ionicons name="chevron-forward" size={20} color={c.muted} /></TouchableOpacity>;
  return <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 110, width: '100%', maxWidth: 900, alignSelf: 'center' }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
    <View style={s.pad}>
      <Image accessibilityLabel="Tavvy" source={isDark ? require('../../assets/brand/tavvy-logo-horizontal-white.png') : require('../../assets/brand/tavvy-logo-horizontal-dark.png')} resizeMode="contain" style={{ width: 161, height: 56, marginLeft: -22, marginVertical: -11 }} />
      <Text accessibilityRole="header" style={[s.h1, { color: c.text }]}>{copy(discovery.title)} <Text style={{ color: c.muted, fontWeight: '500' }}>{copy(discovery.subtitle)}</Text></Text>
      <View style={[s.find, { backgroundColor: c.panel, borderColor: p.searching ? c.link : c.panel }]}>
        <Ionicons name="search" size={21} color={c.muted} />
        <TextInput accessibilityLabel={copy('What are you in the mood for?')} placeholder={copy('What are you in the mood for?')} placeholderTextColor={c.muted} value={p.query} onChangeText={p.onQuery} onFocus={p.onFocus} onBlur={p.onBlur} onSubmitEditing={p.onSearch} returnKeyType="search" style={{ flex: 1, fontSize: 17, color: c.text, height: 56 }} />
        {!!p.query && <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Clear')} onPress={p.onClear} style={s.clear}><Ionicons name="close" size={22} color={c.muted} /></TouchableOpacity>}
      </View>
      {p.searching && p.suggestions.length > 0 && <View style={[s.found, { backgroundColor: c.panel }]}>{p.suggestions.slice(0, 6).map((item, index) => <TouchableOpacity key={`${item.type}-${index}`} accessibilityRole="button" onPress={() => p.onSuggestion(item)} style={s.foundRow}><Ionicons name={ICON[item.type] || 'location'} size={21} color={c.link} /><View style={{ flex: 1 }}><Text style={[s.name, { color: c.text }]}>{copy(item.title)}</Text>{!!item.subtitle && <Text style={[s.small, { color: c.muted }]}>{copy(item.subtitle)}</Text>}</View></TouchableOpacity>)}</View>}
      {p.searching && p.suggestions.length > 0 ? null : p.controls}
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.kinds}>
      {([['Map', 'map', p.onMap], ...KINDS.map(([kind, icon]) => [kind, icon, () => p.onKind(kind)])] as [string, any, () => void][]).map(([label, icon, press]) => <TouchableOpacity key={label} accessibilityRole="button" onPress={press} style={[s.kind, { backgroundColor: c.panel }]}><Ionicons name={icon} size={18} color={c.link} /><Text style={{ color: c.text, fontSize: 17 }}>{copy(label)}</Text></TouchableOpacity>)}
    </ScrollView>
    <View style={[s.pad, s.section]}>
      {heading(copy('Near you'), near.length > 2 ? copy('Surprise me') : undefined, () => p.onPlace(p.places[Math.floor(Math.random() * p.places.length)]))}
      {!near.length && (p.loading ? <Text accessibilityLiveRegion="polite" style={{ color: c.muted, fontSize: 17 }}>{copy('Looking for places…')}</Text> : row('navigate-outline', copy(p.located ? 'No places here yet' : 'See places near you'), copy(p.located ? 'Tap to try again.' : 'Tavvy uses your location only to find them.'), p.onLocate))}
    </View>
    {near.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }}>{near.map(place => {
      const away = formatPlaceDistance(place.distance, unit), detail = [word(categoryName(place.subcategory || place.category)), away === 'Nearby' ? copy(away) : away].filter(Boolean).join(' · ');
      return <TouchableOpacity key={place.id} accessibilityRole="button" accessibilityLabel={`${place.name}, ${detail}`} onPress={() => p.onPlace(place)} style={{ width: 236 }}><Picture place={place} style={[s.photo, { height: 177, backgroundColor: c.soft }]} /><Text numberOfLines={1} style={[s.name, { color: c.text }]}>{place.name}</Text><Text numberOfLines={1} style={[s.small, { color: c.muted }]}>{detail}</Text></TouchableOpacity>;
    })}</ScrollView>}
    {p.stories}
    <View style={[s.pad, s.section]}>
      {heading(copy('More to explore'), copy('See everything'), p.onTools)}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 13, rowGap: 18 }}>{WORLDS.map(([id, label, image]) => <TouchableOpacity key={id} accessibilityRole="button" onPress={() => p.onWorld(id)} style={{ width: tile }}><Image source={image} style={[s.photo, { height: tile * 0.75, backgroundColor: c.soft }]} /><Text style={[s.name, { color: c.text }]}>{copy(label)}</Text></TouchableOpacity>)}</View>
    </View>
    <View style={[s.pad, s.section, { gap: 10 }]}>
      {row('card', copy('Your eCard'), copy('One link with everything about you. Free to make.'), p.onECard)}
      {row('add-circle', copy('Add a place'), copy('A restaurant, a ride, even a public restroom.'), p.onAdd)}
      {row('heart-outline', copy('How Tavvy works'), copy('No stars. People tap what was good, how it felt and what to know first.'), p.onHelp)}
    </View>
  </ScrollView>;
}
const s = StyleSheet.create({
  pad: { paddingHorizontal: 20 }, section: { marginTop: 38 }, h1: { fontSize: 33, lineHeight: 38, letterSpacing: -1.1, fontWeight: '700', marginTop: 26, marginBottom: 22 }, h2: { fontSize: 23, lineHeight: 28, letterSpacing: -0.5, fontWeight: '700', flex: 1 },
  find: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, borderRadius: 29, borderWidth: 2, paddingLeft: 18, paddingRight: 6 }, clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  found: { borderRadius: 22, padding: 7, marginTop: 8 }, foundRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58, paddingHorizontal: 13, paddingVertical: 8 },
  kinds: { paddingHorizontal: 20, gap: 9, marginTop: 18 }, kind: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, borderRadius: 23, paddingHorizontal: 18 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 9, minHeight: 44 }, link: { minHeight: 44, justifyContent: 'center' }, photo: { width: '100%', borderRadius: 20, marginBottom: 9 },
  badge: { position: 'absolute', left: 10, bottom: 19, backgroundColor: '#000a', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 15, minHeight: 76, borderRadius: 20, paddingHorizontal: 17, paddingVertical: 14 }, name: { fontSize: 17, lineHeight: 22, fontWeight: '600' }, small: { fontSize: 15, lineHeight: 21, marginTop: 2 },
});
