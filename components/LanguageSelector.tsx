/** Language row for Settings, and the list it opens. */
import React, { useState } from 'react';
import { Alert, I18nManager, Modal, Text, TouchableOpacity } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { SUPPORTED_LANGUAGES, changeLanguage, getCurrentLanguage } from '../i18n';
import { Row, StepScreen, Title, useStepColors } from './steps/StepScreen';

export function InlineLanguageSelector() {
  const { t } = useTranslation(), c = useStepColors(), current = getCurrentLanguage();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const choose = async (code: string, rtl: boolean) => {
    if (busy) return; if (code === current.code) { setOpen(false); return; }
    setBusy(true);
    try {
      await changeLanguage(code); setOpen(false);
      if (rtl !== I18nManager.isRTL) { I18nManager.allowRTL(rtl); I18nManager.forceRTL(rtl); Alert.alert(t('settings.restartRequired', { lng: code, defaultValue: 'Restart Required' }), t('settings.restartMessage', { lng: code, defaultValue: 'Please restart the app for the layout changes to take effect.' }), [{ text: t('common.ok', { lng: code, defaultValue: 'OK' }) }]); }
    } catch (error) { console.error('[language]', error); } finally { setBusy(false); }
  };
  return <><TouchableOpacity accessibilityRole="button" onPress={() => setOpen(true)} style={{ minHeight: 56, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 10 }}><Text style={{ flex: 1, color: c.text, fontSize: 17 }}>{t('settings.language')}</Text><Text style={{ color: c.muted, fontSize: 16 }}>{current.nativeName}</Text><Ionicons name="chevron-forward" size={18} color={c.muted} /></TouchableOpacity>
    <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}><StepScreen step={0} of={0} onClose={() => setOpen(false)}><Title>{t('settings.selectLanguage')}</Title>{SUPPORTED_LANGUAGES.map(language => <Row key={language.code} role="radio" on={language.code === current.code} text={language.nativeName === language.name ? language.name : `${language.nativeName} · ${language.name}`} onPress={() => void choose(language.code, language.rtl)} />)}</StepScreen></Modal></>;
}
