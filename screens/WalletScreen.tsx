/** Cards you keep from pros, ready to call, text or add to your contacts. Same as the website. */
import React, { useCallback, useEffect, useState } from 'react';
import { Image, Linking, Text, TouchableOpacity, View, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Contacts from 'expo-contacts';
import { openNewContact } from '../lib/androidContacts';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import ContentSafetyActions from '../components/ContentSafetyActions';
import { UndoBar } from '../components/PlaceRow';
import { Field, Hint, Main, Note, Quiet, StepScreen, Title } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useCatalogCopy } from '../hooks/useCatalogCopy';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { supabase } from '../lib/supabaseClient';
import { WalletCard, filterWallet, readWallet, removeWalletCard, saveWalletCard } from '../lib/wallet';

const hex = (value: string) => /^#[0-9a-f]{6}$/i.test(value) ? value : '#6c2496';
export default function WalletScreen() {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), word = useCatalogCopy(), { user, loading } = useAuth(), userId = user?.id || null;
  const [cards, setCards] = useState<WalletCard[]>([]), [state, setState] = useState<'loading' | 'ready' | 'error'>('loading'), [retry, setRetry] = useState(0), [open, setOpen] = useState(''), [text, setText] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [gone, setGone] = useState<WalletCard | null>(null);
  useEffect(() => { setCards([]); setState('loading'); setGone(null); setNote(''); }, [userId]);
  useFocusEffect(useCallback(() => { if (loading) return; let live = true; readWallet(supabase, userId, AsyncStorage).then(rows => { if (live) { setCards(rows); setState('ready'); } }).catch(() => { if (live) setState('error'); }); return () => { live = false; }; }, [userId, loading, retry]));
  const change = async (card: WalletCard, keep: boolean) => { if (busy) return; setBusy(true); setNote(''); try { if (keep) await saveWalletCard(supabase, userId, card, AsyncStorage); else await removeWalletCard(supabase, userId, card.id, AsyncStorage); setCards(rows => keep ? [card, ...rows.filter(row => row.id !== card.id)] : rows.filter(row => row.id !== card.id)); setGone(keep ? null : card); } catch { setNote('That did not save. Check your internet and try again.'); } finally { setBusy(false); } };
  const go = (url: string) => void Linking.openURL(url).catch(() => setNote('We could not open that.'));
  const contact = async (card: WalletCard) => { setNote(''); if (Platform.OS === 'android') { try { await openNewContact({ name: card.companyName, company: card.companyName, jobTitle: card.category, phone: card.phone, email: card.email }); } catch { setNote('We could not open that.'); } return; } try { const { status } = await Contacts.requestPermissionsAsync(); if (status !== 'granted') { setNote('Allow contacts for Tavvy in your phone settings, then try again.'); return; } await Contacts.addContactAsync({ contactType: Contacts.ContactTypes.Company, name: card.companyName, company: card.companyName, jobTitle: card.category, phoneNumbers: card.phone ? [{ label: 'work', number: card.phone }] : [], emails: card.email ? [{ label: 'work', email: card.email }] : [] } as Contacts.Contact); setNote('Added to your contacts.'); } catch { setNote('That did not save. Check your internet and try again.'); } };
  const shown = filterWallet(cards, text), act = (label: string, press: () => void) => <TouchableOpacity key={label} accessibilityRole="button" onPress={press} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 17, backgroundColor: '#fff', justifyContent: 'center' }}><Text style={{ color: '#202124', fontSize: 16, fontWeight: '600' }}>{copy(label)}</Text></TouchableOpacity>;
  return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}><Title>{copy(state === 'ready' && !cards.length && !gone ? 'Keep the cards of pros you like' : 'Wallet')}</Title>
    {state === 'loading' && <Hint>{copy('Loading…')}</Hint>}
    {state === 'error' && <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => { setState('loading'); setRetry(retry + 1); }} /></>}
    {state === 'ready' && !cards.length && !gone && <><Hint>{copy('Next time you need them, call or text with one tap.')}</Hint><Main text={copy('Find a pro')} onPress={() => navigation.navigate('Pros', { screen: 'ProsHome' })} /></>}
    {cards.length > 6 && <Field accessibilityLabel={copy('Search')} placeholder={copy('Search')} value={text} onChangeText={setText} />}
    {shown.map(card => { const line = [card.category && word(card.category), [card.city.trim(), card.state].filter(Boolean).join(', ')].filter(Boolean).join(' · '); return <LinearGradient key={card.id} colors={[hex(card.gradientColors[0]), hex(card.gradientColors[1])]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 22, overflow: 'hidden', marginBottom: 12 }}>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: open === card.id }} onPress={() => setOpen(open === card.id ? '' : card.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 92, padding: 18 }}><View style={{ width: 54, height: 54, borderRadius: 27, overflow: 'hidden', backgroundColor: '#0003', alignItems: 'center', justifyContent: 'center' }}>{card.profilePhoto ? <Image source={{ uri: card.profilePhoto }} style={{ width: 54, height: 54 }} /> : <Text style={{ color: '#fff', fontSize: 22, fontWeight: '700' }}>{card.companyName.trim().charAt(0).toUpperCase()}</Text>}</View><View style={{ flex: 1 }}><Text style={{ color: '#fff', fontSize: 19, fontWeight: '700', textShadowColor: '#0006', textShadowRadius: 2 }}>{card.companyName}</Text>{!!line && <Text style={{ color: '#fff', fontSize: 15, marginTop: 3, textShadowColor: '#0006', textShadowRadius: 2 }}>{line}</Text>}</View></TouchableOpacity>
      {open === card.id && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 18, paddingBottom: 18 }}>{!!card.phone && act('Call', () => go(`tel:${card.phone}`))}{!!card.phone && act('Text', () => go(`sms:${card.phone}`))}{!!card.email && act('Email', () => go(`mailto:${card.email}`))}{act('Add to contacts', () => void contact(card))}{act('Remove', () => void change(card, false))}<ContentSafetyActions kind="pro_card" contentId={card.id} onChanged={() => void removeWalletCard(supabase, userId, card.id, AsyncStorage).catch(() => {}).finally(() => setCards(rows => rows.filter(row => row.id !== card.id)))} trigger={show => act('Report or block', show)} /></View>}
    </LinearGradient>; })}
    {!!text && !shown.length && <Note>{copy('Nothing matches that. Try another word.')}</Note>}
    {!!note && <Note>{copy(note)}</Note>}
    {gone && <UndoBar text={`${gone.companyName} · ${copy('Removed')}`} undo={copy('Undo')} onUndo={() => void change(gone, true)} />}
  </StepScreen>;
}
