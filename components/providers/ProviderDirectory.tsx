/** The list of pros (or Realtors): one search box, one row per business. Same as the website. */
import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import ToolHeader from '../ToolHeader';
import { Field, Hint, Main, Note, Quiet, Row, useStepColors } from '../steps/StepScreen';
import { useCatalogCopy } from '../../hooks/useCatalogCopy';
import { useProviderRead } from '../../hooks/useProviderRead';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { listProviders, providerArea, ProviderKind, providerName, publicWebUrl } from '../../lib/providerPublic';
import { supabase } from '../../lib/supabaseClient';

export const tradeName = (trade?: string | null) => (trade || '').replace(/[_-]+/g, ' ').trim().replace(/(^|\s)\S/g, letter => letter.toUpperCase());
export default function ProviderDirectory({ kind, initialCategory = '', initialQuery = '', initialLocation = '' }: { kind: ProviderKind; initialCategory?: string; initialQuery?: string; initialLocation?: string }) {
  const c = useStepColors(), copy = useReleaseCopy(), word = useCatalogCopy(), navigation = useNavigation<any>(), realtor = kind === 'realtor';
  const [query, setQuery] = useState(initialQuery), [submitted, setSubmitted] = useState(initialQuery), [offset, setOffset] = useState(0);
  const params = { kind, category: initialCategory || undefined, query: submitted, location: initialLocation || undefined, offset }, state = useProviderRead(JSON.stringify(params), () => listProviders(supabase, params)), providers = state.value?.providers || [];
  const search = (text: string) => { setOffset(0); setSubmitted(text.trim()); };
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}><ToolHeader title={realtor ? 'Realtors' : initialCategory ? word(tradeName(initialCategory)) : 'Browse pros'} />
    <FlatList data={state.loading || state.error ? [] : providers} keyExtractor={p => p.id} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled"
      ListHeaderComponent={!realtor || submitted || providers.length ? <Field accessibilityLabel={copy('Name, business or city')} placeholder={copy('Name, business or city')} autoCorrect={false} returnKeyType="search" clearButtonMode="while-editing" maxLength={120} value={query} onChangeText={text => { setQuery(text); if (!text) search(''); }} onSubmitEditing={() => search(query)} /> : null}
      ListEmptyComponent={state.loading ? <ActivityIndicator accessibilityLabel={copy('Loading…')} color={c.accent} style={{ marginTop: 30 }} /> : state.error ? <><Note>{copy('This list did not load.')}</Note><Quiet text={copy('Try again')} onPress={state.retry} /></> : <><Hint>{copy(submitted ? 'No match. Try another name or city.' : realtor ? 'No Realtors are on Tavvy yet.' : 'No pros here yet.')}</Hint>{!submitted && realtor && <Main text={copy('Browse pros')} onPress={() => navigation.navigate('Pros', { screen: 'ProsBrowse' })} />}</>}
      renderItem={({ item: p }) => { const photo = publicWebUrl(p.profile_photo_url || p.logo_url), detail = [p.trade_category ? word(tradeName(p.trade_category)) : p.brokerage_name, providerArea(p)].filter(Boolean).join(' · '); return <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate(realtor ? 'RealtorDetail' : 'ProsProfile', realtor ? { realtorId: p.id } : { slug: p.id })} style={[s.person, { backgroundColor: c.panel }]}>{photo ? <Image source={{ uri: photo }} style={s.photo} /> : <View style={[s.photo, s.center, { backgroundColor: c.tint }]}><Text style={{ color: c.link, fontSize: 22, fontWeight: '700' }}>{providerName(p).charAt(0)}</Text></View>}<View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17, fontWeight: '600' }}>{providerName(p)}</Text>{!!detail && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 20, marginTop: 2 }}>{detail}</Text>}</View><Ionicons name="chevron-forward" size={18} color={c.muted} /></TouchableOpacity>; }}
      ListFooterComponent={<>{offset > 0 && <Quiet text={copy('Previous')} onPress={() => setOffset(value => Math.max(0, value - 24))} />}{state.value?.hasMore && <Quiet text={copy('Show more')} onPress={() => setOffset(value => value + 24)} />}{!realtor && <View style={{ marginTop: 12 }}><Row icon="chatbubble-ellipses-outline" text={copy('Not sure who to call? Save a short request')} onPress={() => navigation.navigate('ProsRequest')} /></View>}</>} />
  </SafeAreaView>;
}
const s = StyleSheet.create({ body: { padding: 20, paddingBottom: 110, width: '100%', maxWidth: 640, alignSelf: 'center' }, person: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 80, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 9 }, photo: { width: 56, height: 56, borderRadius: 16 }, center: { alignItems: 'center', justifyContent: 'center' } });
