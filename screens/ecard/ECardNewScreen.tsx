import { useBackKey } from '../../hooks/useBackKey';
import FocusedStatusBar from '../../components/FocusedStatusBar';
/** Three short steps: pick a look, say who it is for, say how to reach you. Saved as a private draft. */
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as FileSystem from 'expo-file-system';
import { decode } from 'base64-arraybuffer';
import { useAuth } from '../../contexts/AuthContext';
import { useThemeContext } from '../../contexts/ThemeContext';
import { useECardEntitlement } from '../../hooks/useECardEntitlement';
import { TEMPLATES, getTemplateById } from '../../config/eCardTemplates';
import { supabase } from '../../lib/supabaseClient';
import TypePicker from '../../components/ecard/wizard/TypePicker';
import TemplateGallery from '../../components/ecard/wizard/TemplateGallery';
import TemplateBrowseFilters from '../../components/ecard/wizard/TemplateBrowseFilters';
import QuickSetup, { QuickSetupValues } from '../../components/ecard/wizard/QuickSetup';
import { ecardColors } from '../../components/ecard/shared-theme';
import { canUseTemplate, readTemplateSelection, browseCategoryForTemplate, browseCategoryForCardType, firstBrowseSelection, BrowsePlan } from '../../lib/ecard/templateSelection';
import { applyDesignColor, createCardDraftPayload } from '../../lib/ecard/creationDraft';
import { isReservedUsername } from '../../config/reservedUsernames';
import { randomSuffix, slugBase, slugWithSuffix } from '../../lib/ecard/slug';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';

type WizardStep = 'template' | 'type' | 'about' | 'reach';

export default function ECardNewScreen() {
  const navigation = useNavigation<any>(), route = useRoute(), copy = useReleaseCopy();
  const preset = useRef(readTemplateSelection((route.params as any)?.template, (route.params as any)?.scheme) || readTemplateSelection(TEMPLATES[0].id, TEMPLATES[0].colorSchemes[0].id)).current!;
  const { user, profile } = useAuth();
  const { isPro, loading: planLoading, error: planError, refresh: retryPlan } = useECardEntitlement();
  const { isDark } = useThemeContext(), c = ecardColors(isDark);
  const [step, setStep] = useState<WizardStep>('template');
  const [cardType, setCardType] = useState<string>(preset.cardType);
  const [galleryFilter, setGalleryFilter] = useState(browseCategoryForTemplate(preset.template.id));
  const [planFilter, setPlanFilter] = useState<BrowsePlan>('all');
  const [setupValues, setSetupValues] = useState<QuickSetupValues>({ name: '', title: '', primaryColor: preset.scheme.primary });
  const [countryCode, setCountryCode] = useState<string | undefined>(), [countryTemplate, setCountryTemplate] = useState<string | undefined>();
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(preset.template.id);
  const [selectedColorSchemeId, setSelectedColorSchemeId] = useState<string | null>(preset.scheme.id);
  const creatingRef = useRef(false), [creating, setCreating] = useState(false);
  const [templateAvailable, setTemplateAvailable] = useState(true), [problem, setProblem] = useState('');

  // Start from what the account already knows; everything stays editable and nothing is saved yet.
  const prefilled = useRef(false);
  useEffect(() => {
    if (!user || prefilled.current) return; prefilled.current = true;
    const known = (user.user_metadata || {}) as Record<string, unknown>, text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
    const photo = text(profile?.avatar_url) || text(known.avatar_url) || text(known.picture);
    setSetupValues(value => ({ ...value, name: value.name || text(profile?.display_name) || text(known.display_name) || text(known.full_name) || text(known.name), photoUrl: value.photoUrl || (/^https:\/\//i.test(photo) ? photo : undefined) }));
  }, [user, profile]);

  const selectedTemplate = getTemplateById(selectedTemplateId || '');
  const selectedAllowed = !!selectedTemplate && canUseTemplate(selectedTemplate, selectedColorSchemeId, isPro);
  const go = (next: WizardStep) => { setProblem(''); setStep(next); };
  const handleTypeSelect = (type: string, country?: string, preferred?: string) => {
    if (!['business', 'personal', 'politician'].includes(type)) return;
    const category = browseCategoryForCardType(type), selection = firstBrowseSelection(category, isPro, preferred);
    setCardType(type); setGalleryFilter(category); setPlanFilter('all'); setCountryCode(country); setCountryTemplate(preferred); setTemplateAvailable(false);
    const allowed = selection && canUseTemplate(selection.template, selection.scheme.id, isPro);
    setSelectedTemplateId(allowed ? selection.template.id : null); setSelectedColorSchemeId(allowed ? selection.scheme.id : null);
    if (allowed) setSetupValues(value => applyDesignColor(value, selection.scheme.primary));
    go('template');
  };
  const handleTemplateSelect = (templateId: string, schemeId: string) => {
    const selection = readTemplateSelection(templateId, schemeId);
    if (!selection) return;
    setSelectedTemplateId(selection.template.id); setSelectedColorSchemeId(selection.scheme.id);
    if (selectedTemplateId !== selection.template.id) {
      setCardType(selection.cardType);
      if (selection.cardType !== 'politician') { setCountryCode(undefined); setCountryTemplate(undefined); }
    }
    setSetupValues(value => applyDesignColor(value, selection.scheme.primary));
  };
  const selectBrowse = (category: string, nextPlan: BrowsePlan) => {
    if (category === galleryFilter && nextPlan === planFilter) return;
    setGalleryFilter(category); setPlanFilter(nextPlan); setTemplateAvailable(false);
    const selection = firstBrowseSelection(category, isPro, selectedTemplateId || undefined, nextPlan);
    if (selection && canUseTemplate(selection.template, selection.scheme.id, isPro)) {
      const scheme = nextPlan !== 'free' && selection.template.id === selectedTemplateId ? selection.template.colorSchemes.find(item => item.id === selectedColorSchemeId) || selection.scheme : selection.scheme;
      handleTemplateSelect(selection.template.id, scheme.id);
    } else { setSelectedTemplateId(null); setSelectedColorSchemeId(null); }
  };

  const handleCreate = async (data: QuickSetupValues) => {
    if (!user || creatingRef.current || planLoading || planError) return;
    if (!selectedAllowed) { setProblem('This design or color requires Pro. Choose an available option or review your plan.'); return; }
    creatingRef.current = true; setCreating(true); setProblem('');
    try {
      let photoUrl = data.photoUrl;
      if (data.photoUri) {
        photoUrl = await uploadProfilePhoto(user.id, data.photoUri);
        if (!photoUrl) throw new Error('Your photo could not upload. Please retry; your details are still here.');
      }
      // The plain name becomes the web address. A short ending is added only when it is taken.
      const base = slugBase(data.name);
      let created: { id: string } | null = null;
      for (let attempt = 0; attempt < 5 && !created; attempt++) {
        const slug = attempt === 0 && base.length >= 2 && !isReservedUsername(base) ? base : slugWithSuffix(base, randomSuffix());
        const payload = createCardDraftPayload({ userId: user.id, slug, templateId: selectedTemplateId!, schemeId: selectedColorSchemeId, cardType, countryCode, values: data, photoUrl, isPro });
        const { data: card, error } = await supabase.from('digital_cards').insert(payload).select().single();
        if (card) created = card as { id: string };
        else if (error?.code !== '23505') break;
      }
      if (!created) throw new Error('Your draft could not be created. Please retry; your details are still here.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      navigation.replace('ECardEdit', { cardId: created.id });
    } catch (failure) { setProblem((failure as Error).message); }
    finally { creatingRef.current = false; setCreating(false); }
  };
  const close = () => { if (!creatingRef.current) navigation.goBack(); };
  const back = () => { if (creatingRef.current) return; if (step === 'template') navigation.goBack(); else go(step === 'reach' ? 'about' : 'template'); };
  useBackKey(back);
  const number = step === 'reach' ? 3 : step === 'about' ? 2 : 1, blocked = !templateAvailable || !selectedAllowed || planLoading || !!planError;

  return <SafeAreaView style={[styles.root, { backgroundColor: c.bg }]} edges={['top', 'bottom', 'left', 'right']}>
    <FocusedStatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
    <View style={styles.header}>
      <TouchableOpacity onPress={back} accessibilityRole="button" accessibilityLabel={copy('Back')} disabled={creating} style={[styles.round, { backgroundColor: c.panel }]}><Ionicons name="chevron-back" size={23} color={c.text} /></TouchableOpacity>
      <View accessible accessibilityLabel={copy('Step {{step}} of 3').replace('{{step}}', String(number))} style={styles.steps}>{[1, 2, 3].map(value => <View key={value} style={[styles.dot, { backgroundColor: value <= number ? c.accent : isDark ? '#433A50' : '#DDD8E3' }]} />)}</View>
      <TouchableOpacity onPress={close} accessibilityRole="button" accessibilityLabel={copy('Close card creation')} disabled={creating} style={[styles.round, { backgroundColor: c.panel }]}><Ionicons name="close" size={23} color={c.text} /></TouchableOpacity>
    </View>
    {!!(problem || planError) && <View accessibilityRole="alert" style={[styles.problem, { backgroundColor: c.panel }]}><Text style={[styles.problemText, { color: c.bad }]}>{copy(problem || planError || '')}</Text>{!!planError && <TouchableOpacity accessibilityRole="button" style={styles.retry} onPress={() => void retryPlan()}><Text style={{ color: c.link, fontWeight: '700', fontSize: 15 }}>{copy('Retry plan check')}</Text></TouchableOpacity>}</View>}
    {step === 'type' && <View style={styles.type}><TypePicker countriesOnly onBack={back} onSelect={handleTypeSelect} isDark={isDark} /></View>}
    {step === 'template' && <View style={styles.template}>
      <View style={styles.intro}><Text accessibilityRole="header" style={[styles.heading, { color: c.text }]}>{copy('Pick a look you like')}</Text><Text style={[styles.lead, { color: c.muted }]}>{copy('You can change it any time.')}</Text></View>
      <TemplateBrowseFilters category={galleryFilter} plan={planFilter} showPlan={!isPro} onChange={selectBrowse} isDark={isDark} />
      {galleryFilter === 'politics-public-service' && <TouchableOpacity accessibilityRole="button" style={styles.country} onPress={() => go('type')}><Text style={{ color: c.link, fontSize: 16, fontWeight: '700' }}>{copy('Choose your country')}{countryCode ? ` · ${countryCode}` : ''}</Text></TouchableOpacity>}
      <TemplateGallery key={`${galleryFilter}:${planFilter}:${countryTemplate || ''}`} cardType={galleryFilter} planFilter={planFilter} countryTemplate={countryTemplate} selectedTemplateId={selectedTemplateId} selectedColorSchemeId={selectedColorSchemeId} onSelect={handleTemplateSelect} onAvailabilityChange={setTemplateAvailable} isPro={isPro} isDark={isDark} />
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: blocked }} disabled={blocked} onPress={() => go('about')} style={[styles.main, { backgroundColor: c.accent, opacity: blocked ? 0.45 : 1 }]}><Text style={styles.mainText}>{copy('Use this design')}</Text></TouchableOpacity>
    </View>}
    {(step === 'about' || step === 'reach') && <QuickSetup step={step} value={setupValues} onChange={setSetupValues} onNext={() => go('reach')} onCreateCard={handleCreate} creating={creating} disabled={planLoading || !!planError || !selectedAllowed} isDark={isDark} />}
  </SafeAreaView>;
}

// ── Helper: Upload profile photo to Supabase storage ────────
async function uploadProfilePhoto(
  userId: string,
  uri: string,
): Promise<string | undefined> {
  try {
    const ext = uri.split('.').pop()?.toLowerCase() || 'jpg';
    const mimeType =
      ext === 'png'
        ? 'image/png'
        : ext === 'gif'
          ? 'image/gif'
          : ext === 'webp'
            ? 'image/webp'
            : 'image/jpeg';

    const path = `${userId}/profile_${Date.now()}.${ext}`;

    const bytes = decode(await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 }));

    const { error } = await supabase.storage
      .from('ecard-assets')
      .upload(path, bytes, {
        contentType: mimeType,
        upsert: false,
      });

    if (error) {
      console.warn('Profile photo upload failed:', error.message);
      return undefined;
    }

    const { data: urlData } = supabase.storage
      .from('ecard-assets')
      .getPublicUrl(path);

    return urlData.publicUrl;
  } catch (err) {
    console.warn('Profile photo upload error:', err);
    return undefined;
  }
}

const styles = StyleSheet.create({
  root: { flex: 1 }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 }, round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  steps: { flexDirection: 'row', gap: 6 }, dot: { width: 26, height: 5, borderRadius: 3 }, problem: { marginHorizontal: 20, marginBottom: 8, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12 }, problemText: { fontSize: 15, lineHeight: 21 }, retry: { minHeight: 44, justifyContent: 'center' },
  type: { flex: 1, paddingHorizontal: 20, paddingTop: 12 }, template: { flex: 1 }, intro: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 12 }, heading: { fontSize: 28, fontWeight: '700', letterSpacing: -0.7 }, lead: { fontSize: 16, marginTop: 4 }, country: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  main: { minHeight: 54, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginHorizontal: 20, marginTop: 8, marginBottom: 12 }, mainText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
});
