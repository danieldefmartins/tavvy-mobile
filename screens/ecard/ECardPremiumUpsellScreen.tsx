/** eCard Pro: what it adds, two prices, one button. iPhone purchases go through Apple. */
import React, { useEffect, useState } from 'react';
import { Alert, Image, Linking, Platform, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { designPicture } from '../../components/ecard/wizard/TemplateGallery';
import { Main, Note, Quiet, StepScreen, Title, useStepColors } from '../../components/steps/StepScreen';
import { TEMPLATES } from '../../config/eCardTemplates';
import { useAuth } from '../../contexts/AuthContext';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { fetchMyECardEntitlement } from '../../lib/ecardEntitlement';
import { ECARD_PRO_ANNUAL, ECARD_PRO_MONTHLY, IAP_ENABLED, PAID_PLANS_VISIBLE } from '../../lib/iapConfig';
import { supabase } from '../../lib/supabaseClient';

const EXTRAS = ['Pro designs', 'Photo galleries', 'Embedded videos', 'Contact forms', 'Professional credentials'];
const PRO_DESIGNS = TEMPLATES.filter(template => template.isPremium && !template.id.startsWith('civic')).slice(0, 8);
export default function ECardPremiumUpsellScreen({ navigation }: any) {
  const { t, i18n } = useTranslation(), copy = useReleaseCopy(), c = useStepColors(), { user, refreshProfile } = useAuth(), ios = Platform.OS === 'ios';
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'yearly'>('yearly'), [isLoading, setIsLoading] = useState(false), [checking, setChecking] = useState(false), [note, setNote] = useState(''), [applePrices, setApplePrices] = useState<Record<string, string>>({}), [applePriceError, setApplePriceError] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios' || !IAP_ENABLED) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void import('../../lib/iap').then(async ({ fetchIapPrices, subscribeToPurchaseResults }) => {
      if (!active) return;
      // The StoreKit sheet reports back asynchronously; this is where the
      // customer learns the purchase (or restore) actually unlocked Pro.
      unsubscribe = subscribeToPurchaseResults(result => {
        if (!active || (result.type === 'success' && result.restored)) return;
        if (result.productId && result.productId !== ECARD_PRO_ANNUAL && result.productId !== ECARD_PRO_MONTHLY) return;
        setIsLoading(false);
        if (result.type === 'success' && (result.productId === ECARD_PRO_ANNUAL || result.productId === ECARD_PRO_MONTHLY)) {
          void refreshProfile();
          Alert.alert(
            result.scheduledChange ? t('iap.planChangeScheduled', { defaultValue: 'Plan change scheduled' }) : copy('Pro access active'),
            result.scheduledChange
              ? t('iap.planChangeScheduledMessage', { defaultValue: 'Apple will switch your plan on {{date}}. Your current Pro access remains active until then.', date: new Date(result.scheduledChange.effectiveAt).toLocaleDateString() })
              : copy('Thank you! Your eCard Pro subscription is active.'),
            [{ text: t('common.ok', { defaultValue: 'OK' }), onPress: () => navigation.goBack() }],
          );
        } else if (result.type === 'error' && !result.cancelled) {
          setNote(result.message);
        }
      });
      try {
        const prices = await fetchIapPrices();
        if (active) setApplePrices(prices);
      } catch {
        if (active) setApplePriceError(true);
      }
    });
    return () => { active = false; unsubscribe?.(); };
  }, []);

  const product = selectedPlan === 'yearly' ? ECARD_PRO_ANNUAL : ECARD_PRO_MONTHLY, priced = !ios || (IAP_ENABLED && !!applePrices[product]);
  const money = (value: number) => new Intl.NumberFormat(i18n.language || 'en', { style: 'currency', currency: 'USD' }).format(value), signIn = () => navigation.navigate('Login', { returnTo: 'ECardPremiumUpsell' });
  const price = (id: 'yearly' | 'monthly') => ios ? applePrices[id === 'yearly' ? ECARD_PRO_ANNUAL : ECARD_PRO_MONTHLY] || '' : money(id === 'yearly' ? 39.99 : 4.99);
  const pay = async () => {
    if (isLoading || !PAID_PLANS_VISIBLE) return; if (!user) { signIn(); return; } setNote(''); setIsLoading(true);
    if (ios) {
      // Apple Guideline 3.1.1: on iPhone this has to go through StoreKit. The result arrives in subscribeToPurchaseResults above, which clears isLoading.
      const { purchaseIapSubscription, isUserCancelled } = await import('../../lib/iap');
      try { await purchaseIapSubscription(product, user.id); } catch (error) { setIsLoading(false); if (!isUserCancelled(error)) { console.warn('[eCard Pro]', error); setNote('Checkout could not open. Nothing was charged. Please try again.'); } }
      return;
    }
    try { const { data, error } = await supabase.functions.invoke('ecard-stripe-create-checkout', { body: { plan_type: selectedPlan === 'yearly' ? 'annual' : 'monthly' } }); if (error || !data?.url) throw error || new Error('No checkout address'); await Linking.openURL(data.url); }
    catch (error) { console.warn('[eCard Pro]', error); setNote('Checkout could not open. Nothing was charged. Please try again.'); } finally { setIsLoading(false); }
  };
  const restore = async () => {
    if (checking) return; if (!user) { signIn(); return; } setChecking(true); setNote('');
    try {
      let trouble = ''; if (ios && IAP_ENABLED) { const { restorePurchases } = await import('../../lib/iap'), outcome = await restorePurchases(); if (outcome.failed > 0) trouble = outcome.messages[0] ?? 'Could not restore purchases. Please try again.'; }
      const pro = (await fetchMyECardEntitlement()).is_pro; if (pro) void refreshProfile();
      setNote(trouble || (pro ? 'Pro is active' : !PAID_PLANS_VISIBLE ? 'Plan not active' : ios && IAP_ENABLED ? 'No previous purchases were found for this Apple ID.' : 'No payment found yet. If you just paid, wait a moment and check again.'));
    } catch (error) { console.warn('[eCard Pro restore]', error); setNote('Could not restore purchases. Please try again.'); } finally { setChecking(false); }
  };
  const small = { color: c.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' as const }, page = (label: string, url: string) => <TouchableOpacity accessibilityRole="link" onPress={() => void Linking.openURL(url).catch(() => setNote('That link did not open. Please try again.'))} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: c.link, fontSize: 15, fontWeight: '600' }}>{copy(label)}</Text></TouchableOpacity>;
  if (!PAID_PLANS_VISIBLE) return <StepScreen step={0} of={0} onClose={() => navigation.goBack()}><Title>{copy('Pro is not in the Android app yet')}</Title>
    <Text style={{ color: c.text, fontSize: 17, lineHeight: 25, marginTop: -8 }}>{copy('Your free card works in full. If you already have Pro, sign in and it is active here too.')}</Text>
    {!!note && <Note>{copy(note)}</Note>}<Main text={copy('Back to my card')} onPress={() => navigation.goBack()} /><Quiet text={copy(checking ? 'Loading…' : 'Check my plan')} onPress={() => void restore()} /></StepScreen>;
  return <StepScreen step={0} of={0} onClose={() => navigation.goBack()}><Title>{copy('Make your card stand out')}</Title><Text style={{ color: c.text, fontSize: 17, lineHeight: 25, marginTop: -8 }}>{copy('Every design and color, photo galleries, videos, contact forms and credentials.')}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 14, paddingHorizontal: 20, paddingVertical: 20 }}>{PRO_DESIGNS.map(template => <Image key={template.id} accessible accessibilityLabel={copy(template.name)} source={{ uri: designPicture(template.id, template.colorSchemes[0].id) }} style={{ width: 142, height: 300, borderRadius: 24, borderWidth: 4, borderColor: '#17151c', backgroundColor: c.panel }} />)}</ScrollView>
    {EXTRAS.map(item => <View key={item} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}><Ionicons name="checkmark" size={21} color={c.link} /><Text style={{ flex: 1, color: c.text, fontSize: 17, lineHeight: 23 }}>{copy(item)}</Text></View>)}
    {ios && !IAP_ENABLED ? <Note>{copy('Purchases through Apple are coming soon.')}</Note> : <><View style={{ height: 8 }} />
      {([['yearly', 'Yearly', 'a year'], ['monthly', 'Monthly', 'a month']] as const).map(([id, label, each]) => <TouchableOpacity key={id} accessibilityRole="radio" accessibilityState={{ checked: selectedPlan === id }} onPress={() => setSelectedPlan(id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, borderRadius: 20, borderWidth: 2, borderColor: selectedPlan === id ? c.link : 'transparent', backgroundColor: c.panel, paddingHorizontal: 18, marginBottom: 10 }}><Ionicons name={selectedPlan === id ? 'checkmark-circle' : 'ellipse-outline'} size={25} color={selectedPlan === id ? c.link : c.muted} /><Text style={{ flex: 1, color: c.text, fontSize: 17, fontWeight: '700' }}>{copy(label)}</Text><Text style={{ color: c.text, fontSize: 17 }}>{price(id) ? copy(each === 'a year' ? '{{price}} a year' : '{{price}} a month').replace('{{price}}', price(id)) : '…'}</Text></TouchableOpacity>)}
      {applePriceError && <Note>{copy('Apple prices could not be loaded. Please reopen this page.')}</Note>}{!!note && <Note>{copy(note)}</Note>}
      <Main text={copy(isLoading ? 'Opening secure checkout…' : 'Get Pro')} disabled={isLoading || !priced} onPress={() => void pay()} /></>}
    {ios && !IAP_ENABLED && !!note && <Note>{copy(note)}</Note>}
    <Quiet text={copy(checking ? 'Loading…' : ios ? 'Restore Purchases' : 'Already paid? Check again')} onPress={() => void restore()} />
    {/* Apple Guideline 3.1.2: renewal terms and links to the terms and privacy pages */}
    <Text style={small}>{copy(ios ? 'Payment is charged to your Apple ID account at confirmation. The subscription renews automatically at the same price unless it is cancelled at least 24 hours before the end of the current period. Manage or cancel it in your App Store account settings.' : 'Renews automatically. Cancel any time.')}</Text>
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 24, marginTop: 6 }}>{page('Terms of Use', 'https://tavvy.com/terms')}{page('Privacy Policy', 'https://tavvy.com/privacy')}</View>
  </StepScreen>;
}
