/** You: who you are on Tavvy, what you have said and what you have kept. */
import React, { useCallback, useEffect, useState } from 'react';
import { Image, Linking, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import PlaceRow from '../components/PlaceRow';
import { Heading, Hint, Main, Note, Quiet, Row, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useReviewWord } from '../hooks/useCatalogCopy';
import { useSavedPlaces } from '../hooks/useFavorite';
import { useProfile } from '../hooks/useProfile';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { MyReviews, loadMyReviews } from '../lib/myReviews';
import { supabase } from '../lib/supabaseClient';
import i18n from '../i18n';

const SOCIAL = [['instagram_url', 'Instagram', 'logo-instagram'], ['tiktok_url', 'TikTok', 'logo-tiktok'], ['youtube_url', 'YouTube', 'logo-youtube'], ['twitter_url', 'X', 'logo-twitter']] as const;
export default function ProfileScreen() {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), said = useReviewWord(), c = useStepColors(), { user, signOut } = useAuth(), { profile, refresh } = useProfile(), { data: saved } = useSavedPlaces();
  const [mine, setMine] = useState<MyReviews | null>(null), [failed, setFailed] = useState(false), [all, setAll] = useState(false), [leaving, setLeaving] = useState(false), [problem, setProblem] = useState('');
  useEffect(() => { setMine(null); setAll(false); setProblem(''); setLeaving(false); }, [user?.id]);
  const load = () => { setFailed(false); loadMyReviews(supabase).then(setMine).catch(() => setFailed(true)); };
  useFocusEffect(useCallback(() => { if (!user) return; let live = true; setFailed(false); void refresh(); loadMyReviews(supabase).then(value => { if (live) setMine(value); }).catch(() => { if (live) setFailed(true); }); return () => { live = false; }; }, [user?.id]));
  if (!user) return <StepScreen step={0} of={0}><Title>{copy('Your Tavvy')}</Title><Hint>{copy('Keep places, share what you know about them and make your own digital card.')}</Hint><Main text={copy('Sign in')} onPress={() => navigation.navigate('Login', { returnTo: 'ProfileMain' })} /><Quiet text={copy('Create an account')} onPress={() => navigation.navigate('SignUp', { returnTo: 'ProfileMain' })} /><View style={{ height: 24 }} /><Row text={copy('Settings')} onPress={() => navigation.navigate('Settings')} /><Row text={copy('Help')} onPress={() => navigation.navigate('HelpSupport')} /></StepScreen>;
  const person: any = profile || {}, known = user.user_metadata || {}, name = person.display_name || known.display_name || known.full_name || copy('Tavvy member'), face = person.avatar_url || known.avatar_url, where = [person.city, person.state].filter(Boolean).join(', '), under = [person.username && `@${person.username}`, where].filter(Boolean).join(' · ');
  const social = SOCIAL.filter(([key]) => /^https?:\/\//i.test(person[key] || '')), reviews = mine?.reviews || [], shown = all ? reviews : reviews.slice(0, 5);
  const day = (value: string) => { const date = new Date(value); return Number.isFinite(date.getTime()) ? date.toLocaleDateString(i18n.language || 'en', { month: 'short', day: 'numeric', year: 'numeric', ...(/T00:00:00/.test(value) ? { timeZone: 'UTC' } : {}) }) : ''; };
  const leave = async () => { setLeaving(true); setProblem(''); try { await signOut(); } catch { setProblem('We could not sign you out. Try again.'); setLeaving(false); } };
  return <StepScreen step={0} of={0}>
    <View style={{ alignItems: 'center', marginBottom: 26 }}><View style={{ width: 96, height: 96, borderRadius: 48, overflow: 'hidden', backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>{face ? <Image source={{ uri: face }} style={{ width: 96, height: 96 }} /> : <Text style={{ color: c.link, fontSize: 38, fontWeight: '700' }}>{String(name).trim().charAt(0).toUpperCase()}</Text>}</View>
      <Text accessibilityRole="header" style={{ color: c.text, fontSize: 30, lineHeight: 35, fontWeight: '700', letterSpacing: -0.9, textAlign: 'center' }}>{name}</Text>{!!under && <Text style={{ color: c.muted, fontSize: 16, marginTop: 6, textAlign: 'center' }}>{under}</Text>}{!!person.bio && <Text style={{ color: c.text, fontSize: 16, lineHeight: 23, marginTop: 6, textAlign: 'center' }}>{person.bio}</Text>}
      {!!social.length && <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>{social.map(([key, label, icon]) => <TouchableOpacity key={key} accessibilityRole="link" accessibilityLabel={label} onPress={() => void Linking.openURL(person[key]).catch(() => setProblem('We could not open that.'))} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.panel, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={20} color={c.text} /></TouchableOpacity>)}</View>}
      <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('EditProfile')} style={{ marginTop: 16, minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: c.panel, justifyContent: 'center' }}><Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{copy('Edit profile')}</Text></TouchableOpacity></View>
    <Row text={`${copy('Saved places')}${saved?.length ? ` · ${saved.length}` : ''}`} onPress={() => navigation.navigate('SavedMain')} /><Row text={copy('Your eCards')} onPress={() => navigation.navigate('MyDigitalCard')} /><Row text={copy('Settings')} onPress={() => navigation.navigate('Settings')} /><Row text={copy('Help')} onPress={() => navigation.navigate('HelpSupport')} />
    <Heading>{`${copy('Your reviews')}${mine?.total ? ` · ${mine.total}` : ''}`}</Heading>
    {failed ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={load} /></>
      : !mine ? <Hint>{copy('Loading…')}</Hint>
      : !mine.reviews ? <Note>{copy('To see or change one, open the place you reviewed.')}</Note>
      : !reviews.length ? <><Note>{copy('Been somewhere lately? A few taps tell the next person what to expect.')}</Note><Main text={copy('Find a place')} onPress={() => navigation.getParent()?.navigate('Home')} /></>
      : <>{shown.map(review => <PlaceRow key={review.id} name={review.place} photo={review.photo} line={[day(review.date), ...review.signals.slice(0, 2).map(label => said(label))].filter(Boolean).join(' · ')} note={review.note || undefined} onPress={() => navigation.navigate('Home', { screen: 'PlaceDetails', params: { placeId: review.placeId } })} />)}{reviews.length > shown.length && <Quiet text={copy('Show all')} onPress={() => setAll(true)} />}</>}
    {!!problem && <Note>{copy(problem)}</Note>}
    <View style={{ height: 20 }} />{leaving ? <Hint center>{copy('Signing out…')}</Hint> : <Quiet text={copy('Sign out')} onPress={() => void leave()} />}
  </StepScreen>;
}
