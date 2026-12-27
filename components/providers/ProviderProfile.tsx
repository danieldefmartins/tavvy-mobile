/** One pro: who they are, how to reach them, what customers said, photos. Same as the website. */
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, DeviceEventEmitter, Image, Linking, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import ContentSafetyActions, { CONTENT_SAFETY_CHANGED } from '../ContentSafetyActions';
import ToolHeader from '../ToolHeader';
import { Heading, Hint, Main, Note, Quiet, Title, useStepColors } from '../steps/StepScreen';
import { tradeName } from './ProviderDirectory';
import ProviderReviewForm from './ProviderReviewForm';
import { useAuth } from '../../contexts/AuthContext';
import { useThemeContext } from '../../contexts/ThemeContext';
import { useCatalogCopy } from '../../hooks/useCatalogCopy';
import { useProviderRead } from '../../hooks/useProviderRead';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { getProvider, getProviderPhotos, getProviderReviews, providerArea, providerContacts, ProviderKind, providerName, PublicProvider, publicWebUrl } from '../../lib/providerPublic';
import { providerTapLabel, ProviderTapKind } from '../../lib/providerReviewTaps';
import { supabase } from '../../lib/supabaseClient';

const ICONS: Record<string, any> = { Call: 'call-outline', Email: 'mail-outline', Website: 'globe-outline' };
function Reviews({ id, kind }: { id: string; kind: ProviderTapKind }) {
  const c = useStepColors(), { isDark } = useThemeContext(), copy = useReleaseCopy(), { i18n } = useTranslation(), [offset, setOffset] = useState(0), feed = useProviderRead(JSON.stringify(['reviews', id, offset]), () => getProviderReviews(supabase, id, offset));
  useEffect(() => { const listener = DeviceEventEmitter.addListener(CONTENT_SAFETY_CHANGED, feed.retry); return () => listener.remove(); }, [feed.retry]);
  if (feed.loading) return <ActivityIndicator accessibilityLabel={copy('Loading…')} color={c.accent} />;
  if (feed.error) return <><Note>{copy('Reviews did not load.')}</Note><Quiet text={copy('Try again')} onPress={feed.retry} /></>;
  if (!feed.value?.reviews.length) return <Hint>{copy('No reviews yet. If you hired them, you can be the first.')}</Hint>;
  return <>{feed.value.reviews.map(review => <View key={review.id} style={[s.said, { backgroundColor: c.panel }]}>
    <View style={s.tags}>{(['main', 'good', 'vibe', 'heads_up'] as const).map(part => { const label = providerTapLabel(kind, part, review[`${part}_tap`]), careful = part === 'heads_up'; return label ? <Text key={part} style={[s.tag, { backgroundColor: careful ? (isDark ? '#5a3c18' : '#f8dca6') : c.tint, color: careful ? (isDark ? '#ffd38a' : '#6b4200') : c.link }]}>{careful ? '! ' : ''}{copy(label)}</Text> : null; })}</View>
    {!!review.title && <Text style={{ color: c.text, fontSize: 17, fontWeight: '600', marginTop: 12 }}>{review.title}</Text>}{!!review.content && <Text style={{ color: c.text, fontSize: 16, lineHeight: 23, marginTop: 10 }}>{review.content}</Text>}
    {!!review.created_at && Number.isFinite(Date.parse(review.created_at)) && <Text style={{ color: c.muted, fontSize: 14, marginTop: 8 }}>{new Date(review.created_at).toLocaleDateString(i18n.language || 'en', { month: 'long', year: 'numeric' })}</Text>}
    <ContentSafetyActions kind="pro_review" contentId={review.id} />
  </View>)}{offset > 0 && <Quiet text={copy('Previous')} onPress={() => setOffset(value => Math.max(0, value - 20))} />}{feed.value.hasMore && <Quiet text={copy('Show more')} onPress={() => setOffset(value => value + 20)} />}</>;
}
function Photos({ id }: { id: string }) {
  const copy = useReleaseCopy(), state = useProviderRead(`photos:${id}`, () => getProviderPhotos(supabase, id));
  if (!state.value?.photos.length) return null;
  return <><Heading>{copy('Photos')}</Heading><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9 }}>{state.value.photos.map(photo => <Image key={photo.id} source={{ uri: photo.image_url }} accessibilityLabel={photo.caption || copy('Photo')} style={s.work} />)}</ScrollView></>;
}
function Profile({ p }: { p: PublicProvider }) {
  const c = useStepColors(), copy = useReleaseCopy(), word = useCatalogCopy(), navigation = useNavigation<any>(), { user } = useAuth(), [problem, setProblem] = useState(''), [version, setVersion] = useState(0);
  const name = providerName(p), realtor = p.provider_type === 'realtor', kind = realtor ? 'realtor' : 'pro', image = publicWebUrl(p.profile_photo_url || p.logo_url), cover = publicWebUrl(p.cover_photo_url || p.cover_image_url), trade = p.trade_category ? word(tradeName(p.trade_category)) : p.brokerage_name || '';
  const years = p.years_experience ?? p.years_in_business, about = p.bio || p.description || p.short_description, contacts = providerContacts(p);
  const facts = [years ? copy('{{count}} years of experience').replace('{{count}}', String(years)) : '', p.license_number ? `${copy('License')}: ${p.license_number}` : '', p.service_areas?.length ? `${copy('Works in')}: ${p.service_areas.join(', ')}` : ''].filter(Boolean);
  const share = async () => { const url = `https://tavvy.com/app/${realtor ? 'realtor' : 'pros/provider'}/${p.id}`; try { await Share.share({ title: name, message: `${name}\n${url}` }); } catch { setProblem('The link could not be shared. Please try again.'); } };
  const reach = (label: string, icon: any, press: () => void, first = false) => <TouchableOpacity key={label} accessibilityRole="button" onPress={press} style={[s.reach, { backgroundColor: first ? c.accent : c.panel }]}><Ionicons name={icon} size={21} color={first ? '#fff' : c.text} /><Text numberOfLines={1} adjustsFontSizeToFit style={{ color: first ? '#fff' : c.text, fontSize: 14, fontWeight: '600' }}>{copy(label)}</Text></TouchableOpacity>;
  return <>
    {cover && <Image source={{ uri: cover }} style={s.cover} />}
    <View style={s.top}>{image ? <Image source={{ uri: image }} style={s.logo} /> : <View style={[s.logo, s.center, { backgroundColor: c.tint }]}><Text style={{ color: c.link, fontSize: 30, fontWeight: '700' }}>{name.charAt(0)}</Text></View>}<View style={{ flex: 1 }}><Text accessibilityRole="header" style={{ color: c.text, fontSize: 26, lineHeight: 31, fontWeight: '700', letterSpacing: -0.6 }}>{name}</Text><Text style={{ color: c.muted, fontSize: 16, lineHeight: 22, marginTop: 3 }}>{[trade, providerArea(p)].filter(Boolean).join(' · ')}</Text></View></View>
    <View style={s.actions}>{contacts.map((contact, index) => reach(contact.label, ICONS[contact.label] || 'globe-outline', () => void Linking.openURL(contact.url).catch(() => setProblem('This could not be opened on your phone.')), index === 0))}{reach('Share', 'share-outline', () => void share())}</View>
    {!!problem && <Note>{copy(problem)}</Note>}
    {(!!about || !!facts.length) && <><Heading>{copy('About')}</Heading>{!!about && <Text style={{ color: c.text, fontSize: 17, lineHeight: 25 }}>{about}</Text>}{facts.map(fact => <Hint key={fact}>{fact}</Hint>)}</>}
    {!!p.specialties?.length && <><Heading>{copy('What they do')}</Heading><View style={s.tags}>{p.specialties.map(item => <View key={item} style={[s.does, { backgroundColor: c.panel }]}><Text style={{ color: c.text, fontSize: 16 }}>{word(item)}</Text></View>)}</View></>}
    <Photos id={p.id} />
    <Heading>{copy('What customers say')}</Heading><Reviews key={`${user?.id}:${version}`} id={p.id} kind={kind} />
    <ProviderReviewForm providerId={p.id} kind={kind} signedIn={!!user} onSaved={() => setVersion(value => value + 1)} />
    {!contacts.length && !realtor && <Quiet text={copy('Ask for a quote')} onPress={() => navigation.navigate('ProsRequest')} />}
  </>;
}
export default function ProviderProfile({ providerKey, kind }: { providerKey: string; kind?: ProviderKind }) {
  const c = useStepColors(), copy = useReleaseCopy(), navigation = useNavigation<any>(), { user } = useAuth(), state = useProviderRead(JSON.stringify(['profile', providerKey, kind]), () => getProvider(supabase, providerKey, kind));
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}><ToolHeader title={kind === 'realtor' ? 'Realtor' : 'Pro'} /><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
    {state.loading ? <ActivityIndicator accessibilityLabel={copy('Loading…')} color={c.accent} />
      : state.error ? <><Title>{copy('This page did not load')}</Title><Main text={copy('Try again')} onPress={state.retry} /></>
      : !state.value ? <><Title>{copy('This pro is not on Tavvy anymore')}</Title><Main text={copy('Browse pros')} onPress={() => navigation.navigate('Pros', { screen: 'ProsBrowse' })} /></>
      : <Profile key={`${user?.id}:${state.value.id}`} p={state.value} />}
  </ScrollView></SafeAreaView>;
}
const s = StyleSheet.create({ body: { padding: 20, paddingBottom: 110, width: '100%', maxWidth: 640, alignSelf: 'center' }, cover: { width: '100%', height: 190, borderRadius: 22, marginBottom: 18 }, top: { flexDirection: 'row', alignItems: 'center', gap: 16 }, logo: { width: 76, height: 76, borderRadius: 22 }, center: { alignItems: 'center', justifyContent: 'center' }, actions: { flexDirection: 'row', gap: 9, marginTop: 20 }, reach: { flex: 1, minHeight: 62, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 4 }, said: { borderRadius: 18, padding: 17, marginBottom: 9 }, tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, tag: { borderRadius: 14, overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 6, fontSize: 15, fontWeight: '600' }, does: { minHeight: 44, borderRadius: 22, paddingHorizontal: 17, justifyContent: 'center' }, work: { width: 200, height: 200, borderRadius: 18 } });
