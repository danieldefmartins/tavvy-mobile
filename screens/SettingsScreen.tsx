import Constants from 'expo-constants';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { getAccountDeletionAvailability, createDeletionViewGuard, deleteCurrentAccount, AccountDeletionUnavailableError, AccountDeletionFailedError } from '../lib/accountDeletion';
import { IAP_ENABLED } from '../lib/iapConfig';
import { accountDeletionCopy } from '../lib/accountDeletionCopy';
import {
  AppSettings,
  getCachedAppSettings,
  loadAppSettings,
  setAppSetting,
  subscribeAppSettings,
} from '../lib/settingsPreferences';
/** Settings: every row here does something. */
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Platform, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useThemeContext } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { InlineLanguageSelector } from '../components/LanguageSelector';
import { Hint, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import BlockedAuthors from '../components/BlockedAuthors';

export default function SettingsScreen() {
  const navigation = useNavigation<any>();
  const { t, i18n } = useTranslation();
  const deletionCopy = accountDeletionCopy(i18n.resolvedLanguage || i18n.language);
  const copy = useReleaseCopy();
  const { user, session, signOut } = useAuth();
  const { isDark, setThemeMode } = useThemeContext(), c = useStepColors();
  const [isCheckingDeletion, setIsCheckingDeletion] = useState(false);
  const [isRestoringPurchases, setIsRestoringPurchases] = useState(false);
  const deletionGuard = useRef(createDeletionViewGuard()).current;
  deletionGuard.setSession(user?.id ?? null, session?.access_token ?? null);
  useEffect(() => {
    deletionGuard.mount();
    setIsCheckingDeletion(false);
    return () => deletionGuard.dispose();
  }, [deletionGuard, user?.id, session?.access_token]);
  
  // Persisted app settings (notifications, privacy, display defaults) — see lib/settingsPreferences.ts
  const [appSettings, setAppSettingsState] = useState<AppSettings>(getCachedAppSettings());
  useEffect(() => {
    loadAppSettings().then(setAppSettingsState);
    return subscribeAppSettings(setAppSettingsState);
  }, []);
  const { distanceUnit, defaultMapLayer } = appSettings;
  const updateSetting = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setAppSettingsState(prev => ({ ...prev, [key]: value }));
    setAppSetting(key, value);
  };

  // Settings also opens from the Pros pages, which have no Tools page of their own.
  const goToTools = () => (navigation as any).navigate('Apps', { screen: 'AppsMain' });
  const handleSignOut = async () => {
    try {
      await signOut();
      goToTools();
    } catch (error) {
      console.error('Error signing out:', error);
    }
  };

  const handleRestorePurchases = async () => {
    if (!IAP_ENABLED) {
      Alert.alert(copy('Restore Purchases'), copy('Purchases through Apple are not available in this version yet.'), [{ text: deletionCopy.close }]);
      return;
    }
    setIsRestoringPurchases(true);
    try {
      // Lazy import: keeps the react-native-iap native module out of this
      // screen's load path until someone actually taps Restore.
      const { restorePurchases: restore } = await import('../lib/iap');
      const { restored, failed, messages } = await restore();
      Alert.alert(
        copy('Restore Purchases'),
        failed > 0
          ? messages[0] || copy('Could not restore purchases. Please try again.')
          : restored > 0 ? copy('Your purchases have been restored.') : copy('No previous purchases were found for this Apple ID.'),
        [{ text: deletionCopy.close }],
      );
    } catch (error) {
      Alert.alert(copy('Restore Purchases'), copy('Could not restore purchases. Please try again.'), [{ text: deletionCopy.close }]);
    } finally {
      setIsRestoringPurchases(false);
    }
  };

  const performDeletion = async (ticket: number) => {
    try {
      await deleteCurrentAccount();
      if (!deletionGuard.current(ticket)) return;
      Alert.alert(deletionCopy.successTitle, deletionCopy.successMessage, [
        { text: deletionCopy.close, onPress: () => { signOut().catch(() => {}); goToTools(); } },
      ]);
    } catch (error) {
      if (!deletionGuard.current(ticket)) return;
      if (error instanceof AccountDeletionUnavailableError) {
        Alert.alert(deletionCopy.title, deletionCopy.unavailable + '\n\n' + deletionCopy.unchanged, [{ text: deletionCopy.close }]);
      } else {
        const message = error instanceof AccountDeletionFailedError ? error.message : deletionCopy.unchanged;
        Alert.alert(deletionCopy.failureTitle, message, [{ text: deletionCopy.close }]);
      }
    } finally {
      if (deletionGuard.current(ticket)) setIsCheckingDeletion(false);
    }
  };

  const handleDeleteAccount = async () => {
    const ticket = deletionGuard.begin();
    setIsCheckingDeletion(true);
    try {
      const availability = await getAccountDeletionAvailability();
      if (!deletionGuard.current(ticket)) return;
      if (availability.status === 'unavailable') {
        setIsCheckingDeletion(false);
        Alert.alert(
          t('auth.deleteAccount', { defaultValue: deletionCopy.title }),
          deletionCopy.unavailable + '\n\n' + deletionCopy.unchanged,
          [{ text: deletionCopy.close }],
        );
        return;
      }
      setIsCheckingDeletion(false);
      Alert.alert(deletionCopy.confirmFirstTitle, deletionCopy.confirmFirstMessage, [
        { text: deletionCopy.cancel, style: 'cancel' },
        {
          text: deletionCopy.confirmFirstContinue,
          style: 'destructive',
          onPress: () => {
            Alert.alert(deletionCopy.confirmSecondTitle, deletionCopy.confirmSecondMessage, [
              { text: deletionCopy.cancel, style: 'cancel' },
              {
                text: deletionCopy.confirmSecondDelete,
                style: 'destructive',
                onPress: () => {
                  if (!deletionGuard.current(ticket)) return;
                  setIsCheckingDeletion(true);
                  performDeletion(ticket);
                },
              },
            ]);
          },
        },
      ]);
    } catch {
      if (deletionGuard.current(ticket)) setIsCheckingDeletion(false);
    }
  };

  const go = (label: string, press: () => void, value?: string) => <Line key={label} label={copy(label)} value={value} onPress={press} />;
  const pick = <T extends string,>(label: string, value: T, options: [T, string][], change: (next: T) => void) => <View style={{ minHeight: 56, paddingLeft: 18, paddingRight: 10, paddingVertical: 8, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}><Text style={{ flexGrow: 1, color: c.text, fontSize: 17 }}>{copy(label)}</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', backgroundColor: c.bg, borderRadius: 14, padding: 3 }}>{options.map(([key, text]) => <TouchableOpacity key={key} accessibilityRole="button" accessibilityState={{ selected: value === key }} onPress={() => change(key)} style={{ minHeight: 42, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 11, backgroundColor: value === key ? c.accent : 'transparent' }}><Text style={{ color: value === key ? '#fff' : c.muted, fontSize: 15, fontWeight: value === key ? '600' : '400' }}>{copy(text)}</Text></TouchableOpacity>)}</View></View>;
  const flip = (label: string, key: 'pushNotifications' | 'locationSharing') => <View style={{ minHeight: 56, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 12 }}><Text style={{ flex: 1, color: c.text, fontSize: 17 }}>{copy(label)}</Text><Switch accessibilityLabel={copy(label)} value={appSettings[key]} onValueChange={value => updateSetting(key, value)} trackColor={{ false: c.soft, true: c.accent }} thumbColor={Platform.OS === 'android' ? '#fff' : undefined} /></View>;
  return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}><Title>{copy('Settings')}</Title>
    <Group title={copy('Your account')}>{user ? [go('Name and photo', () => navigation.navigate('Apps', { screen: 'EditProfile' })), go('Password', () => navigation.navigate('Login', { mode: 'password' }))] : [go('Sign in', () => navigation.navigate('Login', { returnTo: 'Settings' })), go('Create account', () => navigation.navigate('SignUp', { returnTo: 'Settings' }))]}</Group>
    <Group title={copy('How Tavvy looks')}><InlineLanguageSelector />{pick('Appearance', isDark ? 'dark' : 'light', [['light', 'Light'], ['dark', 'Dark']], next => setThemeMode(next as 'light' | 'dark'))}{pick('Distances in', distanceUnit, [['miles', 'Miles'], ['km', 'Kilometers']], next => updateSetting('distanceUnit', next as AppSettings['distanceUnit']))}{pick('Map', defaultMapLayer, [['standard', 'Standard'], ['dark', 'Dark'], ['satellite', 'Satellite']], next => updateSetting('defaultMapLayer', next as AppSettings['defaultMapLayer']))}</Group>
    <Group title={copy('This phone')}>{flip('Notifications', 'pushNotifications')}{flip('Use my location', 'locationSharing')}</Group>
    {user && <Group title={copy('Safety')}><BlockedAuthors /></Group>}
    <Group title={copy('Help and rules')}>{[go('Help', () => navigation.navigate('Apps', { screen: 'HelpSupport' })), go('Community Guidelines', () => navigation.navigate('Apps', { screen: 'CommunityGuidelines' })), go('Privacy Policy', () => void Linking.openURL('https://tavvy.com/privacy')), go('Terms of Service', () => void Linking.openURL('https://tavvy.com/terms')), ...(Platform.OS === 'ios' ? [go('Restore Purchases', () => { if (!isRestoringPurchases) void handleRestorePurchases(); }, isRestoringPurchases ? '…' : undefined)] : [])]}</Group>
    {user && <><TouchableOpacity accessibilityRole="button" onPress={() => void handleSignOut()} style={{ minHeight: 54, borderRadius: 17, backgroundColor: c.panel, alignItems: 'center', justifyContent: 'center', marginTop: 26 }}><Text style={{ color: c.text, fontSize: 17, fontWeight: '700' }}>{t('auth.signOut')}</Text></TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" disabled={isCheckingDeletion} onPress={() => void handleDeleteAccount()} style={{ minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 4 }}><Text style={{ color: isDark ? '#ff9c94' : '#b3261e', fontSize: 16 }}>{isCheckingDeletion ? copy('Loading…') : t('auth.deleteAccount')}</Text></TouchableOpacity></>}
    <Hint center>{t('common.version', { version: Constants.expoConfig?.version || '' })}</Hint>
  </StepScreen>;
}
const Group = ({ title, children }: { title: string; children: React.ReactNode }) => { const c = useStepColors(), rows = React.Children.toArray(children); return <View style={{ marginBottom: 22 }}><Text accessibilityRole="header" style={{ color: c.muted, fontSize: 15, fontWeight: '600', marginLeft: 4, marginBottom: 8 }}>{title}</Text><View style={{ backgroundColor: c.panel, borderRadius: 20, overflow: 'hidden' }}>{rows.map((row, index) => <View key={index} style={index ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.muted + '55' } : undefined}>{row}</View>)}</View></View>; };
const Line = ({ label, value, onPress }: { label: string; value?: string; onPress: () => void }) => { const c = useStepColors(); return <TouchableOpacity accessibilityRole="button" onPress={onPress} style={{ minHeight: 56, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Text style={{ flex: 1, color: c.text, fontSize: 17 }}>{label}</Text>{!!value && <Text style={{ color: c.muted, fontSize: 16 }}>{value}</Text>}<Ionicons name="chevron-forward" size={18} color={c.muted} /></TouchableOpacity>; };
