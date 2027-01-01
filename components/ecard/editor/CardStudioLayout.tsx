/** The card itself is the editor: tap a part, change it below, and it saves on its own. */
import React, { useRef, useState } from 'react';
import { Alert,Linking, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { KeyboardAvoidingView } from '../../KeyboardSpace';
import { useBackKey } from '../../../hooks/useBackKey';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useReleaseCopy } from '../../../hooks/useReleaseCopy';
import { supabase } from '../../../lib/supabaseClient';
import { useEditor } from '../../../lib/ecard/EditorContext';
import { useAutoSave } from '../../../lib/ecard/useAutoSave';
import { EditPart } from '../../../lib/ecard/editTarget';
import { cardAddress } from '../../../lib/ecard/shareLinks';
import { saveBeforePublishing, nativeECardRequiresPro } from '../../../lib/ecard/editorActions';
import { getTemplateById } from '../../../config/eCardTemplates';
import ShareCardSheet from '../ShareCardSheet';
import { ecardColors } from '../shared-theme';
import StudioPreview from './StudioPreview';
import { SectionFieldsOnly } from './shared/EditorSection';
import ProfileSection from './sections/ProfileSection';
import ContactSection from './sections/ContactSection';
import SocialSection from './sections/SocialSection';
import LinksSection from './sections/LinksSection';
import MediaSection from './sections/MediaSection';
import TemplateColorSection from './sections/TemplateColorSection';
import ImagesLayoutSection from './sections/ImagesLayoutSection';
import TypographySection from './sections/TypographySection';
import CivicSection from './sections/CivicSection';
import MobileBusinessSection from './sections/MobileBusinessSection';
import AdvancedSection from './sections/AdvancedSection';

type Group = 'details' | 'links' | 'look' | 'more';
/** Every part belongs to one of four groups, and only one part is on screen at a time. */
const GROUPS: { id: Group; label: string; icon: keyof typeof Ionicons.glyphMap; parts: [EditPart, string][] }[] = [
  { id: 'details', label: 'Details', icon: 'person-outline', parts: [['profile', 'About you'], ['contact', 'Contact'], ['social', 'Social']] },
  { id: 'links', label: 'Links', icon: 'link-outline', parts: [['links', 'Links']] },
  { id: 'look', label: 'Look', icon: 'brush-outline', parts: [['design', 'Design'], ['type', 'Text & buttons'], ['images', 'Images']] },
  { id: 'more', label: 'More', icon: 'ellipsis-horizontal-circle-outline', parts: [['media', 'Photos & videos'], ['menu', 'Menu'], ['civic', 'Campaign'], ['pro', 'Business extras'], ['publish', 'Publishing']] },
];
const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

interface Props { isDark: boolean; isPro: boolean; userId?: string; onBack: () => void }
export default function CardStudioLayout({ isDark, isPro, userId, onBack }: Props) {
  const copy = useReleaseCopy(), c = ecardColors(isDark);
  const insets = useSafeAreaInsets(), navigation = useNavigation<any>(), { width, height } = useWindowDimensions();
  const { state, dispatch } = useEditor();
  const { isSaving, isDirty, saveError, saveNow } = useAutoSave({ userId, isPro });
  const latest = useRef({ isSaving, isDirty, saveError, saveNow }); latest.current = { isSaving, isDirty, saveError, saveNow };
  const [part, setPart] = useState<EditPart>('profile'), [open, setOpen] = useState(false);
  const [publishing, setPublishing] = useState(false), publishingRef = useRef(false);
  const [actionError, setActionError] = useState(''), [share, setShare] = useState<'' | 'share' | 'live'>('');
  const card = state.card, templateId = card?.template_id || 'basic', published = card?.is_published === true;
  const wide = width >= 820;
  const shown: Partial<Record<EditPart, boolean>> = {
    menu: templateId === 'mobile-business', civic: templateId.startsWith('civic-') || templateId === 'politician-generic',
    pro: templateId.startsWith('pro-') || templateId === 'business-card' || templateId === 'cover-card',
  };
  const groups = GROUPS.map(item => ({ ...item, parts: item.parts.filter(([id]) => shown[id] !== false) }));
  const group = groups.find(item => item.parts.some(([id]) => id === part)) || groups[0];
  const show = (next: EditPart) => { setPart(shown[next] === false ? 'design' : next); setOpen(true); };

  useBackKey(open && !wide ? () => setOpen(false) : undefined);

  /** Finish whatever is still being saved, then save anything newer. */
  const settle = async (): Promise<boolean> => {
    for (let round = 0; round < 3; round++) {
      for (let wait = 0; latest.current.isSaving && wait < 100; wait++) await pause(150);
      if (!latest.current.isDirty && !latest.current.saveError) return true;
      if (await latest.current.saveNow()) return true;
      await pause(60);
      if (latest.current.saveError) return false;
    }
    return false;
  };
  // Leaving saves by itself. We only stop someone when their work really could not be saved.
  const leaving = useRef(false);
  usePreventRemove(isDirty || isSaving, ({ data }) => {
    if (leaving.current) return;
    leaving.current = true;
    void settle().then(saved => {
      if (saved) { navigation.dispatch(data.action); return; }
      Alert.alert(copy('Your latest changes are not saved'), copy('Check your connection and try again. Your changes are still here.'), [
        { text: copy('Keep editing'), style: 'cancel' },
        { text: copy('Leave without saving'), style: 'destructive', onPress: () => navigation.dispatch(data.action) },
      ]);
    }).finally(() => { leaving.current = false; });
  });

  const publish = async () => {
    if (!card || !userId || publishingRef.current) return;
    if (!isPro && nativeECardRequiresPro(card, state.links, !!getTemplateById(templateId)?.isPremium)) {
      Alert.alert(copy('Pro features'), `${copy('Gallery photos, embedded videos, contact forms and professional credentials are Pro extras.')} ${copy('Your existing content stays on your card.')}`, [{ text: copy('Keep editing'), style: 'cancel' }, { text: copy('View Pro plan'), onPress: () => navigation.navigate('ECardPremiumUpsell') }]);
      return;
    }
    publishingRef.current = true; setPublishing(true); setActionError('');
    try {
      const saved = await saveBeforePublishing(settle, async () => {
        const { error, data } = await supabase.from('digital_cards').update({ is_published: true }).eq('id', card.id).eq('user_id', userId).select('id,is_published').single();
        if (error || !data?.is_published) throw new Error('Your card could not be published. Your saved content is still here.');
        dispatch({ type: 'PUBLICATION_UPDATED', published: true });
      });
      if (saved) setShare('live'); else setActionError('Your latest changes have not saved. Retry saving before publishing.');
    } catch (failure) { setActionError((failure as Error).message); }
    finally { publishingRef.current = false; setPublishing(false); }
  };
  const takeOffline = async () => {
    if (!card || !userId || publishingRef.current) return;
    publishingRef.current = true; setPublishing(true); setActionError('');
    try {
      const { error, data } = await supabase.from('digital_cards').update({ is_published: false }).eq('id', card.id).eq('user_id', userId).select('id,is_published').single();
      if (error || !data || data.is_published) throw new Error('Your card could not be unpublished. Please try again.');
      dispatch({ type: 'PUBLICATION_UPDATED', published: false });
    } catch (failure) { setActionError((failure as Error).message); }
    finally { publishingRef.current = false; setPublishing(false); }
  };
  const confirmOffline = () => Alert.alert(copy('Take card offline'), copy('Take this card offline? Its link and QR code stop working until you publish it again.'), [{ text: copy('Cancel'), style: 'cancel' }, { text: copy('Take card offline'), style: 'destructive', onPress: () => void takeOffline() }]);

  const status = saveError ? 'Could not save' : isSaving || isDirty ? 'Saving…' : 'Changes saved';
  const problem = saveError || actionError, common = { isDark, isPro };
  const row = (label: string, icon: keyof typeof Ionicons.glyphMap, action: () => void, danger = false) => <TouchableOpacity accessibilityRole="button" disabled={publishing} onPress={action} style={[styles.row, { backgroundColor: c.soft }]}><Ionicons name={icon} size={21} color={danger ? c.bad : c.text} /><Text style={[styles.rowText, { color: danger ? c.bad : c.text }]}>{copy(label)}</Text></TouchableOpacity>;
  const fields = <SectionFieldsOnly.Provider value={true}>
    {part === 'profile' && <ProfileSection {...common} />}
    {part === 'contact' && <ContactSection {...common} />}
    {part === 'social' && <SocialSection {...common} />}
    {part === 'links' && <LinksSection {...common} />}
    {part === 'design' && <TemplateColorSection {...common} />}
    {part === 'type' && <TypographySection {...common} />}
    {part === 'images' && <ImagesLayoutSection {...common} />}
    {part === 'media' && <MediaSection {...common} />}
    {part === 'menu' && <MobileBusinessSection {...common} />}
    {part === 'civic' && <CivicSection {...common} />}
    {part === 'pro' && <AdvancedSection {...common} />}
    {part === 'publish' && <View style={styles.publish}>
      <Text style={[styles.note, { color: c.muted }]}>{copy(published ? 'Your card is live. Changes appear on it as soon as they save.' : 'Only you can see this card until you publish it.')}</Text>
      {published ? <>{row('Share & QR', 'qr-code-outline', () => setShare('share'))}{row('Open my card', 'open-outline', () => void Linking.openURL(cardAddress(card)))}{row('Take card offline', 'eye-off-outline', confirmOffline, true)}</> : row('Publish', 'globe-outline', () => void publish())}
    </View>}
  </SectionFieldsOnly.Provider>;
  const panel = <View style={[styles.panel, wide ? styles.sidePanel : [styles.bottomPanel, { height: Math.min(height * 0.62, 620) }], { backgroundColor: c.panel }]}>
    <View style={styles.panelTop}><Text accessibilityRole="header" style={[styles.panelTitle, { color: c.text }]}>{copy(group.label)}</Text>
      {!wide && <TouchableOpacity accessibilityRole="button" onPress={() => setOpen(false)} style={styles.done}><Text style={[styles.doneText, { color: c.link }]}>{copy('Done')}</Text></TouchableOpacity>}</View>
    {group.parts.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.parts} contentContainerStyle={styles.partsRow}>{group.parts.map(([id, label]) => <TouchableOpacity key={id} accessibilityRole="tab" accessibilityState={{ selected: part === id }} onPress={() => setPart(id)} style={[styles.part, { backgroundColor: part === id ? c.text : c.soft }]}><Text style={{ color: part === id ? c.panel : c.text, fontSize: 15, fontWeight: '600' }}>{copy(label)}</Text></TouchableOpacity>)}</ScrollView>}
    <ScrollView key={part} style={styles.fields} contentContainerStyle={styles.fieldsContent} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">{fields}</ScrollView>
  </View>;

  return <View style={[styles.root, { backgroundColor: c.bg, paddingTop: insets.top }]}>
    <View style={styles.header}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Back to my cards')} onPress={onBack} style={[styles.back, { backgroundColor: c.panel }]}><Ionicons name="chevron-back" size={23} color={c.text} /></TouchableOpacity>
      <View style={styles.heading}><Text numberOfLines={1} style={[styles.title, { color: c.text }]}>{card?.full_name || copy('Your eCard')}</Text>
        <Text accessibilityLiveRegion="polite" numberOfLines={1} style={[styles.status, { color: c.muted }]}>{copy(published ? 'Live' : 'Private draft')} · {copy(status)}</Text></View>
      <TouchableOpacity accessibilityRole="button" disabled={publishing} onPress={() => published ? setShare('share') : void publish()} style={[styles.primary, { backgroundColor: c.accent, opacity: publishing ? 0.6 : 1 }]}>{published && <Ionicons name="share-outline" size={19} color="#FFFFFF" />}<Text style={styles.primaryText}>{copy(publishing ? 'Publishing…' : published ? 'Share' : 'Publish')}</Text></TouchableOpacity>
    </View>
    {!!problem && <View accessibilityRole="alert" style={[styles.alert, { backgroundColor: c.panel }]}><Text style={[styles.alertText, { color: c.bad }]}>{copy(problem)}</Text><TouchableOpacity accessibilityRole="button" onPress={() => saveError ? void saveNow() : setActionError('')} style={styles.alertButton}><Text style={{ color: c.link, fontSize: 15, fontWeight: '700' }}>{copy(saveError ? 'Retry saving' : 'Dismiss')}</Text></TouchableOpacity></View>}
    <KeyboardAvoidingView style={[styles.body, wide && styles.wideBody]} behavior="padding">
      <View style={styles.preview}>
        <Text style={[styles.hint, { color: c.muted }]}>{copy('Tap any part of your card to change it.')}</Text>
        <View style={styles.card}><StudioPreview isDark={isDark} onEdit={show} /></View>
      </View>
      {(wide || open) && panel}
      {!wide && !open && <View style={[styles.dock, { backgroundColor: c.panel, marginBottom: Math.max(insets.bottom, 12) }]}>{groups.map(item => <TouchableOpacity key={item.id} accessibilityRole="button" onPress={() => show(group.id === item.id ? part : item.parts[0][0])} style={styles.dockItem}><Ionicons name={item.icon} size={23} color={c.text} /><Text numberOfLines={1} style={[styles.dockText, { color: c.text }]}>{copy(item.label)}</Text></TouchableOpacity>)}</View>}
      {wide && <View style={styles.wideGroups}>{groups.map(item => <TouchableOpacity key={item.id} accessibilityRole="tab" accessibilityLabel={copy(item.label)} accessibilityState={{ selected: group.id === item.id }} onPress={() => setPart(item.parts[0][0])} style={[styles.wideGroup, { backgroundColor: group.id === item.id ? c.text : c.panel }]}><Ionicons name={item.icon} size={22} color={group.id === item.id ? c.panel : c.text} /><Text numberOfLines={1} style={[styles.dockText, { color: group.id === item.id ? c.panel : c.text }]}>{copy(item.label)}</Text></TouchableOpacity>)}</View>}
    </KeyboardAvoidingView>
    {!!share && !!card && <ShareCardSheet card={card} title={share === 'live' ? copy('Your card is live') : undefined} isDark={isDark} onClose={() => setShare('')} />}
  </View>;
}
const styles = StyleSheet.create({
  root: { flex: 1 }, header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, heading: { flex: 1, minWidth: 0 }, title: { fontSize: 17, fontWeight: '700', letterSpacing: -0.2 }, status: { fontSize: 13, marginTop: 2 },
  primary: { minHeight: 44, paddingHorizontal: 18, borderRadius: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }, primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  alert: { marginHorizontal: 16, marginBottom: 10, borderRadius: 18, paddingLeft: 16, flexDirection: 'row', alignItems: 'center' }, alertText: { flex: 1, fontSize: 14, lineHeight: 20, paddingVertical: 12 }, alertButton: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' },
  body: { flex: 1, minHeight: 0 }, wideBody: { flexDirection: 'row', gap: 16, paddingHorizontal: 20, paddingBottom: 20 }, preview: { flex: 1, minHeight: 0, minWidth: 0 }, hint: { textAlign: 'center', fontSize: 14, marginBottom: 10, paddingHorizontal: 20 },
  card: { flex: 1, minHeight: 0, width: '100%', maxWidth: 452, alignSelf: 'center', paddingHorizontal: 16 },
  panel: { overflow: 'hidden' }, bottomPanel: { flexShrink: 1, marginTop: 12, borderTopLeftRadius: 28, borderTopRightRadius: 28 }, sidePanel: { width: 400, borderRadius: 28 },
  panelTop: { flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 8, paddingTop: 10, minHeight: 56 }, panelTitle: { flex: 1, fontSize: 21, fontWeight: '700', letterSpacing: -0.4 }, done: { minHeight: 44, minWidth: 64, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' }, doneText: { fontSize: 17, fontWeight: '700' },
  parts: { flexGrow: 0 }, partsRow: { gap: 8, paddingHorizontal: 20, paddingBottom: 14, paddingTop: 4 }, part: { minHeight: 44, borderRadius: 22, paddingHorizontal: 17, justifyContent: 'center' }, fields: { flex: 1 }, fieldsContent: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40 },
  dock: { flexDirection: 'row', marginTop: 12, marginHorizontal: 16, borderRadius: 28, paddingVertical: 6, paddingHorizontal: 6, shadowColor: '#140C1E', shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 5 }, dockItem: { flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 4 }, dockText: { fontSize: 12.5, fontWeight: '600' },
  wideGroups: { gap: 10 }, wideGroup: { width: 80, minHeight: 64, borderRadius: 20, gap: 4, alignItems: 'center', justifyContent: 'center' },
  publish: { gap: 10 }, note: { fontSize: 16, lineHeight: 23, marginBottom: 6 }, row: { minHeight: 54, borderRadius: 16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }, rowText: { fontSize: 16, fontWeight: '600' },
});
