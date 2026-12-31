/** Pros home: pick a service, see the pros, or join as one. Same as the website. */
import React, { useCallback, useEffect, useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import ToolHeader from '../components/ToolHeader';
import { Heading, Main, Quiet, Title, useStepColors } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useCatalogCopy } from '../hooks/useCatalogCopy';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { listProviders, providerArea, providerName, PublicProvider, publicWebUrl } from '../lib/providerPublic';
import { supabase } from '../lib/supabaseClient';

const SERVICES = [['plumber', 'Plumber', 'water-outline'], ['electrician', 'Electrician', 'flash-outline'], ['house-cleaning', 'House Cleaning', 'sparkles-outline'], ['handyman', 'Handyman', 'hammer-outline'], ['hvac', 'HVAC', 'snow-outline'], ['roofing', 'Roofing', 'home-outline'], ['landscaping', 'Landscaping', 'leaf-outline'], ['painting', 'Painting', 'brush-outline'], ['moving', 'Moving', 'bus-outline']] as const;
const TIPS = ['Ask two or three pros for a price.', 'Check the license and insurance.', 'Get the price and dates in writing.', 'Never pay for everything upfront.'];
export default function ProsHomeScreen() {
  const copy = useReleaseCopy(), word = useCatalogCopy(), c = useStepColors(), navigation = useNavigation<any>(), { user } = useAuth(), [pros, setPros] = useState<PublicProvider[]>([]), [more, setMore] = useState(false), [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => { try { const result = await listProviders(supabase as any, { kind: 'pros' }); setPros(result.providers.slice(0, 4)); setMore(result.providers.length > 4); } catch { /* The rest of the screen still works. */ } }, []);
  useEffect(() => { void load(); }, [load]);
  const row = (key: string, icon: React.ReactNode, title: string, detail: string, open: () => void) => <TouchableOpacity key={key} accessibilityRole="button" onPress={open} style={[s.row, { backgroundColor: c.panel }]}><View style={[s.square, { backgroundColor: c.tint }]}>{icon}</View><View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17, fontWeight: '600' }}>{title}</Text>{!!detail && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 20, marginTop: 2 }}>{detail}</Text>}</View><Ionicons name="chevron-forward" size={18} color={c.muted} /></TouchableOpacity>;
  return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg }}><ToolHeader title="Pros" />
    <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} tintColor={c.accent} onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} />}>
      <Title>{copy('What do you need help with?')}</Title>
      <View style={s.grid}>{SERVICES.map(([slug, name, icon]) => <TouchableOpacity key={slug} accessibilityRole="button" onPress={() => navigation.navigate('ProsRequest', { service: slug })} style={[s.service, { backgroundColor: c.panel }]}><Ionicons name={icon} size={26} color={c.link} /><Text numberOfLines={word(name).trim().split(/\s+/).length} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: c.text, fontSize: 15, textAlign: 'center' }}>{word(name)}</Text></TouchableOpacity>)}</View>
      <Main text={copy('See all services')} onPress={() => navigation.navigate('ProsRequest')} />
      {!!pros.length && <><Heading>{copy('Contact a pro directly')}</Heading>{pros.map(pro => { const photo = publicWebUrl(pro.profile_photo_url || pro.logo_url), trade = (pro.trade_category || '').replace(/[-_]/g, ' '); return row(pro.id, photo ? <Image source={{ uri: photo }} style={s.photo} /> : <Text style={{ color: c.link, fontSize: 20, fontWeight: '700' }}>{providerName(pro).charAt(0)}</Text>, providerName(pro), [trade && word(trade.charAt(0).toUpperCase() + trade.slice(1)), providerArea(pro)].filter(Boolean).join(' · '), () => navigation.navigate('ProsProfile', { slug: pro.slug, id: pro.id })); })}{more && <Quiet text={copy('See all pros')} onPress={() => navigation.navigate('ProsBrowse', {})} />}</>}
      <Heading>{copy('Before you hire')}</Heading><View style={[s.tips, { backgroundColor: c.panel }]}>{TIPS.map(tip => <View key={tip} style={{ flexDirection: 'row', gap: 10 }}><Ionicons name="checkmark" size={20} color={c.link} /><Text style={{ flex: 1, color: c.text, fontSize: 16, lineHeight: 22 }}>{copy(tip)}</Text></View>)}</View>
      <View style={{ height: 24 }} />{row('pro', <Ionicons name="person-outline" size={22} color={c.link} />, copy('I am a pro'), copy('Show your business to people near you.'), () => navigation.navigate(user ? 'ProsDashboard' : 'ProsRegistration'))}
    </ScrollView></SafeAreaView>;
}
const s = StyleSheet.create({ body: { padding: 20, paddingBottom: 110, width: '100%', maxWidth: 600, alignSelf: 'center' }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, service: { flexGrow: 1, flexBasis: '30%', minHeight: 104, borderRadius: 22, padding: 10, gap: 9, alignItems: 'center', justifyContent: 'center' }, row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 10 }, square: { width: 46, height: 46, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, photo: { width: 46, height: 46 }, tips: { borderRadius: 22, padding: 18, gap: 10 } });
