/** My eCards: every action is visible. Share, Edit, and a sheet with the rest. */
import { PAID_PLANS_VISIBLE } from '../../lib/iapConfig';
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import FocusedStatusBar from '../../components/FocusedStatusBar';
import CardSearchBar from '../../components/ecard/hub/CardSearchBar';
import ECardSheet from '../../components/ecard/ECardSheet';
import ShareCardSheet from '../../components/ecard/ShareCardSheet';
import { designPicture } from '../../components/ecard/wizard/TemplateGallery';
import { ecardColors } from '../../components/ecard/shared-theme';
import { useAuth } from '../../contexts/AuthContext';
import { useThemeContext } from '../../contexts/ThemeContext';
import { useECardEntitlement } from '../../hooks/useECardEntitlement';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { removableMediaPaths } from '../../lib/ecard/cardMedia';
import { nativeECardRequiresPro } from '../../lib/ecard/editorActions';
import { getTemplateById } from '../../config/eCardTemplates';
import { readECardLinks, replaceECardLinks } from '../../lib/ecard/linkPersistence';
import { cardAddress } from '../../lib/ecard/shareLinks';
import { supabase } from '../../lib/supabaseClient';

interface CardData { id: string; full_name: string; title?: string | null; company?: string | null; slug: string; is_published: boolean; profile_photo_url: string | null; gradient_color_1: string; gradient_color_2: string; view_count: number; template_id?: string; [key: string]: any }

export default function ECardHubScreen() {
  const copy = useReleaseCopy(), navigation = useNavigation<any>(), { user } = useAuth(), { isDark } = useThemeContext(), c = ecardColors(isDark);
  const { isPro, loading: planLoading, error: planError, refresh: refreshEntitlement } = useECardEntitlement();
  const [cards, setCards] = useState<CardData[]>([]), [state, setState] = useState<'loading' | 'ready' | 'error'>('loading'), [refreshing, setRefreshing] = useState(false);
  const [duplicating, setDuplicating] = useState<string | null>(null), [searchQuery, setSearchQuery] = useState(''), [problem, setProblem] = useState('');
  const [menuCard, setMenuCard] = useState<CardData | null>(null), [shareCard, setShareCard] = useState<CardData | null>(null), [publishing, setPublishing] = useState(false);

  const filteredCards = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return cards;
    return cards.filter(card => [card.full_name, card.title, card.company, card.is_published ? `live ${copy('Live')}` : `draft ${copy('Draft')}`].some(value => (value || '').toLowerCase().includes(query)));
  }, [cards, searchQuery, copy]);

  const fetchCards = useCallback(async () => {
    if (!user) { setCards([]); setState('ready'); setRefreshing(false); return; }
    const { data, error } = await supabase.from('digital_cards').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
    // Cards already on screen stay there; an empty list must never stand in for a failed load.
    if (error || !data) { setCards(current => { setState(current.length ? 'ready' : 'error'); return current; }); }
    else { setCards(data as CardData[]); setState('ready'); }
    setRefreshing(false);
  }, [user]);
  useFocusEffect(useCallback(() => { void fetchCards(); void refreshEntitlement(); }, [fetchCards, refreshEntitlement]));

  const handleDuplicateCard = async (card: CardData) => {
    if (!user || duplicating) return;
    setDuplicating(card.id);
    try {
      const { data: fullCard } = await supabase.from('digital_cards').select('*').eq('id', card.id).eq('user_id', user.id).single();
      if (!fullCard) { throw new Error('unavailable'); }
      const links = await readECardLinks(supabase, card.id, true);
      const suffix = Math.random().toString(36).substring(2, 6);
      const { id, created_at, updated_at, slug, view_count, tap_count, review_count, review_rating, ...rest } = fullCard;
      const newSlug = (slug || 'card') + '-copy-' + suffix;
      const { data: newCard, error } = await supabase.from('digital_cards').insert({
        ...rest, user_id: user.id, slug: newSlug,
        full_name: (fullCard.full_name || 'Card') + ' (Copy)',
        is_published: false, view_count: 0, tap_count: 0, review_count: 0, review_rating: 0,
      }).select().single();
      if (error || !newCard) { throw new Error('unavailable'); }
      if (newCard.id === card.id || newCard.user_id !== user.id || newCard.is_published !== false) throw new Error('The new draft could not be verified.');
      try {
        // Fresh IDs for the copy; hidden links remain hidden. Never copy counters or ownership.
        await replaceECardLinks(supabase, newCard.id, links.map((link, index) => ({ ...link, id: `copy-${index}` })));
      } catch (error) {
        // Only this newly created private draft is removed; shared source media stays intact.
        await supabase.from('digital_cards').delete().eq('id', newCard.id).eq('user_id', user.id).eq('is_published', false);
        throw error;
      }
      navigation.navigate('ECardEdit', { cardId: newCard.id });
    } catch (err) {
      console.error('Duplicate error:', err);
      setProblem('Failed to duplicate card.');
    } finally {
      setDuplicating(null);
    }
  };

  const handleDeleteCard = async (card: CardData) => {
    try {
      if (!user) return;
      // The card goes first: a failed delete must never cost photos.
      const { data: removed, error } = await supabase.from('digital_cards').delete().eq('id', card.id).eq('user_id', user.id).select('id');
      if (error || !removed?.length) throw error || new Error('The card was not deleted.');
      // Copies share photos with the original. Keep any file another card still shows.
      const { data: others, error: othersError } = await supabase.from('digital_cards').select('*').eq('user_id', user.id);
      const paths = othersError || !others ? [] : removableMediaPaths(card, others);
      if (paths.length) await supabase.storage.from('ecard-assets').remove(paths);
      setCards(prev => prev.filter(c => c.id !== card.id));
    } catch (err) {
      console.error('Error deleting card:', err);
      setProblem('Failed to delete card. Please try again.');
    }
  };

  const confirmDelete = (card: CardData) => Alert.alert(copy('Delete Card?'), `${copy('This will permanently remove')} "${card.full_name || copy('Untitled Card')}" ${copy('and all its data. This cannot be undone.')}`, [{ text: copy('Cancel'), style: 'cancel' }, { text: copy('Delete'), style: 'destructive', onPress: () => void handleDeleteCard(card) }]);
  const create = () => navigation.navigate('ECardNew'), edit = (card: CardData) => navigation.navigate('ECardEdit', { cardId: card.id });
  // Same rule as the editor: a card using Pro parts is published from there, where the plan is explained.
  const publish = async (card: CardData) => {
    if (!user || publishing) return;
    if (planLoading || planError || (!isPro && nativeECardRequiresPro(card, [], !!getTemplateById(card.template_id || 'basic')?.isPremium))) { setShareCard(null); edit(card); return; }
    setPublishing(true);
    try {
      const { data, error } = await supabase.from('digital_cards').update({ is_published: true }).eq('id', card.id).eq('user_id', user.id).select('id,is_published').single();
      if (error || !data?.is_published) throw new Error('unavailable');
      const live = { ...card, is_published: true };
      setCards(all => all.map(item => item.id === card.id ? live : item)); setShareCard(live);
    } catch { setShareCard(null); setProblem('Your card could not be published. Please try again.'); }
    finally { setPublishing(false); }
  };
  const back = () => navigation.canGoBack() ? navigation.goBack() : navigation.navigate('AppsMain');
  const menu = !menuCard ? [] : [
    ...(menuCard.is_published ? [['Open my card', 'eye-outline', () => void Linking.openURL(cardAddress(menuCard)), false]] : []),
    ['Visits and messages', 'bar-chart-outline', () => navigation.navigate('ECardStats', { cardId: menuCard.id }), false],
    ['Make a copy', 'copy-outline', () => void handleDuplicateCard(menuCard), false],
    ['Delete', 'trash-outline', () => confirmDelete(menuCard), true],
  ] as [string, keyof typeof Ionicons.glyphMap, () => void, boolean][];

  return <SafeAreaView style={[styles.root, { backgroundColor: c.bg }]} edges={['top', 'left', 'right']}>
    <FocusedStatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
    <View style={styles.header}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Back')} onPress={back} style={[styles.round, { backgroundColor: c.panel }]}><Ionicons name="chevron-back" size={23} color={c.text} /></TouchableOpacity>
      <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: c.text }]}>{copy('My eCards')}</Text>
      {cards.length > 0 && <TouchableOpacity accessibilityRole="button" onPress={create} style={[styles.create, { backgroundColor: c.accent }]}><Ionicons name="add" size={21} color="#FFFFFF" /><Text style={styles.createText}>{copy('New card')}</Text></TouchableOpacity>}
    </View>
    {!!problem && <View accessibilityRole="alert" style={[styles.problem, { backgroundColor: c.panel }]}><Text style={[styles.problemText, { color: c.bad }]}>{copy(problem)}</Text><TouchableOpacity accessibilityRole="button" onPress={() => setProblem('')} style={styles.dismiss}><Text style={{ color: c.link, fontSize: 15, fontWeight: '700' }}>{copy('Dismiss')}</Text></TouchableOpacity></View>}
    {state === 'loading' ? <ActivityIndicator accessibilityLabel={copy('Loading…')} style={styles.center} size="large" color={c.accent} />
      : <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void fetchCards(); void refreshEntitlement(); }} tintColor={c.accent} colors={[c.accent]} />}>
        {state === 'error' ? <View style={styles.empty}><Text accessibilityRole="alert" style={[styles.emptyText, { color: c.muted }]}>{copy('Your cards could not load. Check your connection and try again.')}</Text><TouchableOpacity accessibilityRole="button" onPress={() => { setState('loading'); void fetchCards(); }} style={[styles.main, { backgroundColor: c.accent }]}><Text style={styles.mainText}>{copy('Try again')}</Text></TouchableOpacity></View>
        : !cards.length ? <View style={styles.empty}>
          <View style={styles.fan}>{[['cover-card', styles.fanLeft], ['basic', styles.fanRight], ['blogger', styles.fanMiddle]].map(([id, place]) => { const template = getTemplateById(id as string); return template ? <Image key={id as string} source={{ uri: designPicture(template.id, template.colorSchemes[0].id) }} style={[styles.fanCard, place as any]} /> : null; })}</View>
          <Text accessibilityRole="header" style={[styles.emptyTitle, { color: c.text }]}>{copy('One card, everything about you')}</Text><Text style={[styles.emptyText, { color: c.muted }]}>{copy('Your contact, links and photos on one page. Share it with a tap or a QR code.')}</Text>
          <TouchableOpacity accessibilityRole="button" onPress={create} style={[styles.main, { backgroundColor: c.accent }]}><Text style={styles.mainText}>{copy('Create my card')}</Text></TouchableOpacity></View>
        : <>
          {cards.length > 5 && <CardSearchBar value={searchQuery} onChangeText={setSearchQuery} isDark={isDark} />}
          {!filteredCards.length && <Text style={[styles.emptyText, { color: c.muted, paddingVertical: 40 }]}>{copy('No cards match')} "{searchQuery}"</Text>}
          {filteredCards.map(card => { const name = card.full_name || copy('Untitled Card'), about = [card.title, card.company].filter(Boolean).join(' · '); return <View key={card.id} style={[styles.card, { backgroundColor: c.panel }]}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${copy('Edit')} ${name}`} onPress={() => edit(card)} onLongPress={() => setMenuCard(card)} style={styles.face}>
              <LinearGradient colors={[card.gradient_color_1 || '#667eea', card.gradient_color_2 || '#764ba2']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.photo}>{card.profile_photo_url ? <Image source={{ uri: card.profile_photo_url }} style={styles.photoImage} /> : <Text style={styles.initial}>{name[0].toUpperCase()}</Text>}</LinearGradient>
              <View style={styles.who}><Text numberOfLines={1} style={[styles.name, { color: c.text }]}>{name}</Text>{!!about && <Text numberOfLines={1} style={{ color: c.muted, fontSize: 15 }}>{about}</Text>}
                <View style={styles.status}><View style={[styles.dot, { backgroundColor: card.is_published ? c.live : c.muted }]} /><Text style={{ color: c.muted, fontSize: 14 }}>{card.is_published ? `${copy('Live')} · ${copy('{{count}} views').replace('{{count}}', String(card.view_count || 0))}` : copy('Private draft')}</Text></View></View>
            </TouchableOpacity>
            <View style={styles.acts}>
              <TouchableOpacity accessibilityRole="button" onPress={() => setShareCard(card)} style={[styles.act, { backgroundColor: c.tint }]}><Ionicons name="share-outline" size={19} color={c.link} /><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.actText, { color: c.link }]}>{copy('Share')}</Text></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" onPress={() => edit(card)} style={[styles.act, { backgroundColor: c.soft }]}><Ionicons name="create-outline" size={19} color={c.text} /><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.actText, { color: c.text }]}>{copy('Edit')}</Text></TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${copy('More for')} ${name}`} onPress={() => setMenuCard(card)} style={[styles.dots, { backgroundColor: c.soft }]}>{duplicating === card.id ? <ActivityIndicator color={c.text} /> : <Ionicons name="ellipsis-horizontal" size={21} color={c.text} />}</TouchableOpacity>
            </View></View>; })}
        </>}
        {PAID_PLANS_VISIBLE && state === 'ready' && !isPro && !planLoading && !planError && cards.length > 0 && <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('ECardPremiumUpsell')} style={styles.plans}><Text style={{ color: c.link, fontSize: 16, fontWeight: '600' }}>{copy('View Pro plan')}</Text></TouchableOpacity>}
      </ScrollView>}
    {menuCard && <ECardSheet title={menuCard.full_name || copy('Untitled Card')} isDark={isDark} onClose={() => setMenuCard(null)}><View style={styles.menu}>{menu.map(([label, icon, action, danger]) => <TouchableOpacity key={label} accessibilityRole="button" onPress={() => { setMenuCard(null); setTimeout(action, 350); }} style={[styles.menuRow, { backgroundColor: c.soft }]}><Ionicons name={icon} size={22} color={danger ? c.bad : c.text} /><Text style={{ color: danger ? c.bad : c.text, fontSize: 17, fontWeight: '600' }}>{copy(label)}</Text></TouchableOpacity>)}</View></ECardSheet>}
    {shareCard && <ShareCardSheet card={shareCard} isDark={isDark} onClose={() => setShareCard(null)} publishing={publishing} onPublish={() => void publish(shareCard)} />}
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  root: { flex: 1 }, header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 }, round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, title: { flex: 1, fontSize: 24, fontWeight: '700', letterSpacing: -0.6 },
  create: { minHeight: 44, borderRadius: 22, paddingLeft: 13, paddingRight: 17, flexDirection: 'row', alignItems: 'center', gap: 5 }, createText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' }, center: { flex: 1 }, content: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 16, paddingBottom: 120, gap: 12 },
  problem: { marginHorizontal: 16, borderRadius: 18, paddingLeft: 16, flexDirection: 'row', alignItems: 'center' }, problemText: { flex: 1, fontSize: 15, lineHeight: 21, paddingVertical: 12 }, dismiss: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16 },
  card: { borderRadius: 26, padding: 14 }, face: { flexDirection: 'row', alignItems: 'center', gap: 14 }, photo: { width: 72, height: 72, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, photoImage: { width: 72, height: 72 }, initial: { color: '#FFFFFF', fontSize: 28, fontWeight: '700' },
  who: { flex: 1, minWidth: 0, gap: 3 }, name: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 }, status: { flexDirection: 'row', alignItems: 'center', gap: 7 }, dot: { width: 8, height: 8, borderRadius: 4 },
  acts: { flexDirection: 'row', gap: 8, marginTop: 14 }, act: { flexGrow: 1, flexShrink: 1, minHeight: 48, paddingHorizontal: 12, borderRadius: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, actText: { flexShrink: 1, fontSize: 16, fontWeight: '700' }, dots: { width: 52, minHeight: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingHorizontal: 12, paddingTop: 20, gap: 12 }, fan: { width: 260, height: 290, marginBottom: 14 }, fanCard: { position: 'absolute', width: 124, height: 262, borderRadius: 20, backgroundColor: '#E9E6EE' }, fanLeft: { left: 8, top: 22, transform: [{ rotate: '-9deg' }] }, fanRight: { right: 8, top: 22, transform: [{ rotate: '9deg' }] }, fanMiddle: { left: 68, top: 6 },
  emptyTitle: { fontSize: 25, fontWeight: '700', letterSpacing: -0.6, textAlign: 'center' }, emptyText: { fontSize: 16, lineHeight: 24, textAlign: 'center' }, main: { alignSelf: 'stretch', minHeight: 54, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginTop: 10 }, mainText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  plans: { minHeight: 48, alignItems: 'center', justifyContent: 'center' }, menu: { gap: 8 }, menuRow: { minHeight: 56, borderRadius: 17, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 14 },
});
