/** The Tavvy Pros plan. Only says what a pro really gets today. iPhone purchases go through Apple. */
import React, { useEffect, useState } from 'react';
import { Alert, Linking, Platform, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { Main, Note, Quiet, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { IAP_ENABLED, PROS_FOUNDING_ANNUAL } from '../lib/iapConfig';

const GETS = ['Your business page, with photos and reviews', 'Customers can write to you', 'Answer requests with your price', 'No fee for each request'];
export default function ProsPaywallScreen() {
  const { t } = useTranslation(), copy = useReleaseCopy(), c = useStepColors(), navigation = useNavigation<any>(), { user } = useAuth(), ios = Platform.OS === 'ios';
  const [loading, setLoading] = useState(false), [note, setNote] = useState(''), [applePrice, setApplePrice] = useState<string | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'ios' || !IAP_ENABLED) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void import('../lib/iap').then(async ({ fetchIapPrices, subscribeToPurchaseResults }) => {
      if (!active) return;
      unsubscribe = subscribeToPurchaseResults(result => {
        if (!active || (result.type === 'success' && result.restored)) return;
        if (result.productId && result.productId !== PROS_FOUNDING_ANNUAL) return;
        setLoading(false);
        if (result.type === 'success' && result.productId === PROS_FOUNDING_ANNUAL) {
          Alert.alert(t('pros.subscribed', { defaultValue: 'You are now subscribed to Tavvy Pros!' }), '', [
            { text: t('common.ok', { defaultValue: 'OK' }), onPress: () => navigation.navigate('ProsDashboard') },
          ]);
        } else if (result.type === 'error' && !result.cancelled) {
          setNote(result.message);
        }
      });
      try {
        const prices = await fetchIapPrices();
        if (active) setApplePrice(prices[PROS_FOUNDING_ANNUAL] ?? null);
      } catch (error) {
        console.warn('[iap] Could not load Pros price:', error); if (active) setNote('Apple prices could not be loaded. Please reopen this page.');
      }
    });
    return () => { active = false; unsubscribe?.(); };
  }, []);

  const later = () => navigation.navigate('ProsDashboard');
  const pay = async () => {
    if (loading) return; if (!user) { navigation.navigate('Login', { returnTo: 'ProsPaywall' }); return; } setNote(''); setLoading(true);
    // Apple Guideline 3.1.1: this has to go through StoreKit. The result arrives in subscribeToPurchaseResults above, which clears loading.
    const { purchaseIapSubscription, isUserCancelled } = await import('../lib/iap');
    try { await purchaseIapSubscription(PROS_FOUNDING_ANNUAL, user.id); } catch (error) { setLoading(false); if (!isUserCancelled(error)) { console.warn('[Tavvy Pros]', error); setNote('Checkout could not open. Nothing was charged. Please try again.'); } }
  };
  const restore = async () => {
    if (loading) return; if (!user) { navigation.navigate('Login', { returnTo: 'ProsPaywall' }); return; } setNote(''); setLoading(true);
    try { const { restorePurchases } = await import('../lib/iap'), { restored, failed, messages } = await restorePurchases(); setNote(failed > 0 ? messages[0] || 'Could not restore purchases. Please try again.' : restored > 0 ? 'Your purchases have been restored.' : 'No previous purchases were found for this Apple ID.'); }
    catch (error) { console.warn('[Tavvy Pros restore]', error); setNote('Could not restore purchases. Please try again.'); } finally { setLoading(false); }
  };
  const page = (label: string, url: string) => <TouchableOpacity accessibilityRole="link" onPress={() => void Linking.openURL(url).catch(() => setNote('That link did not open. Please try again.'))} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: c.link, fontSize: 15, fontWeight: '600' }}>{copy(label)}</Text></TouchableOpacity>;
  return <StepScreen step={0} of={0} onClose={() => navigation.goBack()}><Title>{copy('Your business on Tavvy')}</Title>
    {GETS.map(item => <View key={item} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 }}><Ionicons name="checkmark" size={21} color={c.link} /><Text style={{ flex: 1, color: c.text, fontSize: 17, lineHeight: 23 }}>{copy(item)}</Text></View>)}
    {!!note && <Note>{copy(note)}</Note>}
    {ios && IAP_ENABLED ? <><Main text={applePrice ? copy(loading ? 'Opening secure checkout…' : '{{price}} a year').replace('{{price}}', applePrice) : copy('Loading…')} disabled={loading || !applePrice} onPress={() => void pay()} /><Quiet text={copy('Not now')} onPress={later} /><Quiet text={copy('Restore Purchases')} onPress={() => void restore()} />
      {/* Apple Guideline 3.1.2: renewal terms and links to the terms and privacy pages */}
      <Text style={{ color: c.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' }}>{copy('Payment is charged to your Apple ID account at confirmation. The subscription renews automatically at the same price unless it is cancelled at least 24 hours before the end of the current period. Manage or cancel it in your App Store account settings.')}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 24, marginTop: 6 }}>{page('Terms of Use', 'https://tavvy.com/terms')}{page('Privacy Policy', 'https://tavvy.com/privacy')}</View></>
      : <><Note>{copy('Plans are not sold in the app yet. Your business page is ready to use.')}</Note><Main text={copy('See my business')} onPress={later} /></>}
  </StepScreen>;
}
