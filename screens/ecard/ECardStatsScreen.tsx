/** Visits and messages for one card. */
import React, { useCallback, useState } from 'react';
import { ActivityIndicator,Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { KeyboardAvoidingView } from '../../components/KeyboardSpace';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import FocusedStatusBar from '../../components/FocusedStatusBar';
import CardMessages from '../../components/ecard/CardMessages';
import ShareCardSheet from '../../components/ecard/ShareCardSheet';
import { ecardColors } from '../../components/ecard/shared-theme';
import { useAuth } from '../../contexts/AuthContext';
import { useThemeContext } from '../../contexts/ThemeContext';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { supabase } from '../../lib/supabaseClient';

interface Card { id: string; full_name?: string; slug?: string; is_published?: boolean; view_count?: number; tap_count?: number; template_id?: string }
export default function ECardStatsScreen() {
  const navigation = useNavigation<any>(), route = useRoute(), copy = useReleaseCopy(), { i18n } = useTranslation();
  const { user, loading: authLoading } = useAuth(), { isDark } = useThemeContext(), c = ecardColors(isDark);
  const cardId = String((route.params as any)?.cardId || '');
  const [card, setCard] = useState<Card | null>(null), [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading'), [sharing, setSharing] = useState(false);
  const userId = user?.id;
  const load = useCallback(async () => {
    if (!userId || !cardId) return;
    const { data, error } = await supabase.from('digital_cards').select('id, full_name, slug, is_published, view_count, tap_count, template_id').eq('id', cardId).eq('user_id', userId).maybeSingle();
    setCard(data as Card | null); setState(error ? 'error' : data ? 'ready' : 'missing');
  }, [userId, cardId]);
  useFocusEffect(useCallback(() => {
    if (authLoading) return;
    if (!userId) { navigation.reset({ index: 0, routes: [{ name: 'Login' }] }); return; }
    void load();
  }, [authLoading, userId, load, navigation]));
  const back = () => navigation.canGoBack() ? navigation.goBack() : navigation.navigate('ECardHub');
  const edit = () => navigation.navigate('ECardEdit', { cardId });
  const number = (value?: number) => (value || 0).toLocaleString(i18n.resolvedLanguage || i18n.language || 'en');
  const visits = card?.view_count || 0, civic = !!card?.template_id && (card.template_id.startsWith('civic-') || card.template_id === 'politician-generic');
  return <SafeAreaView style={[styles.root, { backgroundColor: c.bg }]} edges={['top', 'left', 'right']}>
    <FocusedStatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
    <View style={styles.header}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Back')} onPress={back} style={[styles.round, { backgroundColor: c.panel }]}><Ionicons name="chevron-back" size={23} color={c.text} /></TouchableOpacity>
      <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: c.text }]}>{card?.full_name || copy('Visits and messages')}</Text>
      {card ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Edit your card')} onPress={edit} style={[styles.round, { backgroundColor: c.panel }]}><Ionicons name="create-outline" size={21} color={c.text} /></TouchableOpacity> : <View style={styles.round} />}
    </View>
    {state === 'loading' ? <ActivityIndicator accessibilityLabel={copy('Loading…')} style={styles.plain} size="large" color={c.accent} />
      : state !== 'ready' || !card ? <View style={styles.plain}><Text accessibilityRole="alert" style={[styles.plainText, { color: c.muted }]}>{copy(state === 'missing' ? 'This card is not in your account.' : 'Your card could not load. Check your connection and try again.')}</Text><TouchableOpacity accessibilityRole="button" onPress={() => { if (state === 'missing') back(); else { setState('loading'); void load(); } }} style={[styles.main, { backgroundColor: c.accent }]}><Text style={styles.mainText}>{copy(state === 'missing' ? 'My eCards' : 'Try again')}</Text></TouchableOpacity></View>
      : <KeyboardAvoidingView style={styles.root} behavior="padding"><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.numbers, { backgroundColor: c.panel }]}>
          <Text style={[styles.hero, { color: c.text }]}>{number(visits)}</Text><Text style={[styles.heroLabel, { color: c.text }]}>{copy(visits === 1 ? 'visit to your card' : 'visits to your card')}</Text>
          {!!card.tap_count && <Text style={[styles.also, { color: c.muted }]}>{number(card.tap_count)} {copy(card.tap_count === 1 ? 'endorsement' : 'endorsements')}</Text>}
          <Text style={[styles.fine, { color: c.muted }]}>{copy(card.is_published ? 'Your own visits are not counted.' : 'Only you can see this card until you publish it.')}</Text>
          <TouchableOpacity accessibilityRole="button" onPress={() => card.is_published ? setSharing(true) : edit()} style={[styles.main, { backgroundColor: c.accent }]}>{card.is_published && <Ionicons name="share-outline" size={21} color="#FFFFFF" />}<Text style={styles.mainText}>{copy(card.is_published ? 'Share your card' : 'Finish and publish')}</Text></TouchableOpacity>
        </View>
        <CardMessages cardId={card.id} isDark={isDark} civic={civic} />
      </ScrollView></KeyboardAvoidingView>}
    {sharing && card && <ShareCardSheet card={card} isDark={isDark} onClose={() => setSharing(false)} />}
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  root: { flex: 1 }, header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8 }, round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, title: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '700' },
  plain: { flex: 1, justifyContent: 'center', padding: 24, gap: 18 }, plainText: { fontSize: 17, lineHeight: 25, textAlign: 'center' }, content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 110 },
  numbers: { borderRadius: 28, padding: 22, marginBottom: 32 }, hero: { fontSize: 68, lineHeight: 74, fontWeight: '300', letterSpacing: -3 }, heroLabel: { fontSize: 18, fontWeight: '600', marginTop: 4 }, also: { fontSize: 16, marginTop: 6 }, fine: { fontSize: 15, lineHeight: 21, marginTop: 8, marginBottom: 20 },
  main: { minHeight: 54, borderRadius: 17, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' }, mainText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
});
