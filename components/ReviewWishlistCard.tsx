/** "Add a place", and a short way to tell us what people want on Tavvy next. Same as the website. */
import React, { useEffect, useState } from 'react';
import { Platform, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { REVIEW_WISHLIST_CATEGORIES, submitReviewWishlist } from '../lib/reviewWishlist';
import { Chip, Chips, Field, Hint, Main, Note, Quiet, useStepColors } from './steps/StepScreen';

const DONE_KEY = '@tavvy_review_wishlist_done';
export default function ReviewWishlistCard() {
  const { user } = useAuth(), copy = useReleaseCopy(), { i18n } = useTranslation(), navigation = useNavigation<any>(), c = useStepColors();
  const [open, setOpen] = useState(false), [done, setDone] = useState(false), [missing, setMissing] = useState(''), [categories, setCategories] = useState<string[]>([]), [sending, setSending] = useState(false), [error, setError] = useState('');
  useEffect(() => { AsyncStorage.getItem(DONE_KEY).then(value => { if (value) setDone(true); }).catch(() => {}); }, []);
  async function send() {
    if (sending) return; setSending(true); setError('');
    try {
      await submitReviewWishlist({ platform: Platform.OS === 'android' ? 'android' : 'ios', userId: user?.id ?? null, missingPlaces: missing, productCategories: categories, locale: i18n.language });
      setDone(true); setOpen(false); AsyncStorage.setItem(DONE_KEY, new Date().toISOString()).catch(() => {});
    } catch (problem) { setError((problem as Error).message); } finally { setSending(false); }
  }
  const row = (icon: any, title: string, detail: string, press?: () => void) => <TouchableOpacity accessibilityRole={press ? 'button' : 'text'} disabled={!press} onPress={press} style={{ flexDirection: 'row', alignItems: 'center', gap: 15, minHeight: 72, borderRadius: 20, paddingHorizontal: 17, paddingVertical: 14, marginBottom: 9, backgroundColor: c.panel }}><Ionicons name={icon} size={23} color={c.link} /><View style={{ flex: 1 }}><Text style={{ fontSize: 17, fontWeight: '600', color: c.text }}>{title}</Text><Text style={{ fontSize: 15, lineHeight: 21, color: c.muted, marginTop: 2 }}>{detail}</Text></View>{press ? <Ionicons name="chevron-forward" size={20} color={c.muted} /> : null}</TouchableOpacity>;
  return <View style={{ marginTop: 32 }}>
    <Text accessibilityRole="header" style={{ fontSize: 21, fontWeight: '700', letterSpacing: -0.4, color: c.text, marginBottom: 13 }}>{copy('Is something missing?')}</Text>
    {row('add-circle', copy('Add a place'), copy('A restaurant, a ride, even a public restroom.'), () => navigation.navigate('UniversalAdd'))}
    {done ? row('checkmark', copy('Thank you'), copy('We read every answer.')) : !open ? row('chatbubble-outline', copy('Tell us what you want next'), copy('One short question.'), () => setOpen(true)) : null}
    {open && !done ? <View style={{ marginTop: 14 }}>
      <Field label={copy('What would you like to see on Tavvy?')} value={missing} onChangeText={setMissing} maxLength={1000} multiline style={{ minHeight: 96, textAlignVertical: 'top' }} />
      <Hint>{copy('Would you review things like these too?')}</Hint><View style={{ height: 10 }} />
      <Chips>{REVIEW_WISHLIST_CATEGORIES.map(item => { const on = categories.includes(item.id); return <Chip key={item.id} text={copy(item.label)} on={on} onPress={() => setCategories(old => on ? old.filter(id => id !== item.id) : [...old, item.id])} />; })}</Chips>
      {error ? <Note>{copy(error)}</Note> : null}
      <Main text={copy(sending ? 'Sending…' : 'Send')} disabled={sending || (!missing.trim() && !categories.length)} onPress={send} />
      <Quiet text={copy('Not now')} onPress={() => setOpen(false)} />
    </View> : null}
  </View>;
}
