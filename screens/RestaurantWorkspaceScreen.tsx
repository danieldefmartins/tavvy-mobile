/** A restaurant owner's page: what is ready, what is missing, one thing to edit at a time. */
import React, { useEffect, useRef, useState } from 'react';
import { Linking, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Chip, Chips, Field, Heading, Hint, Main, Note, Quiet, Row, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useOwnerRequestScope } from '../hooks/useOwnerRequestScope';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { getRestaurantWorkspace, isPlaceId, linkRestaurantCard, OwnerWorkspace, RESTAURANT_LINKS, saveRestaurantDetails, WEEK_DAYS } from '../lib/restaurantOwner';
import { supabase } from '../lib/supabaseClient';

type Section = '' | 'about' | 'hours' | 'links' | 'card';
const ALWAYS = ['Closed', 'Open 24 hours'], TIMES = /^(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d(?:,(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d)*$/;
/** "example.com" is enough: we add the https:// ourselves. */
const full = (link: string) => { const text = link.trim(); return !text || /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`; };
const onSite = (link: string, domain?: string) => { if (!link) return true; try { const url = new URL(link); return url.protocol === 'https:' && !url.username && !url.password && (!domain || url.hostname === domain || url.hostname.endsWith('.' + domain)); } catch { return false; } };

export default function RestaurantWorkspaceScreen({ navigation, route }: any) {
  const { user } = useAuth(), copy = useReleaseCopy(), c = useStepColors(), locale = useTranslation().i18n.language || 'en', placeId = route?.params?.placeId;
  const [workspaceData, setW] = useState<OwnerWorkspace | null>(null), [loadedFor, setLoadedFor] = useState(''), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState(''), [section, setSection] = useState<Section>('');
  const ownerKey = `${user?.id || ''}:${placeId || ''}`, scope = useOwnerRequestScope(ownerKey), loadSequence = useRef(0), w = loadedFor === ownerKey ? workspaceData : null;
  const [phone, setPhone] = useState(''), [website, setWebsite] = useState(''), [description, setDescription] = useState(''), [hours, setHours] = useState<Record<string, string>>({}), [links, setLinks] = useState<Record<string, string>>({});
  const fill = (x: OwnerWorkspace) => {
    const saved = x.place.hours as Record<string, unknown> | null | undefined;
    setPhone(x.place.phone || ''); setWebsite(x.place.website || ''); setDescription(x.place.description || '');
    setHours(Object.fromEntries(WEEK_DAYS.map(day => [day, typeof saved?.[day] === 'string' ? saved[day] as string : '']))); setLinks(Object.fromEntries(RESTAURANT_LINKS.map(link => [link.key, x.links?.[link.key] || ''])));
  };
  const load = async (quiet = false) => {
    if (!user || !isPlaceId(placeId)) return; const valid = scope.capture(), request = ++loadSequence.current, current = () => valid() && request === loadSequence.current;
    if (!quiet) setLoading(true); setError('');
    try { const x = await getRestaurantWorkspace(supabase, placeId); if (!current()) return; setW(x); setLoadedFor(ownerKey); fill(x); }
    catch (failure) { if (current()) setError((failure as Error).message); } finally { if (current()) setLoading(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setBusy(false); setMessage(''); setError(''); setSection(''); if (user && isPlaceId(placeId)) void load(); else setLoading(false); }, [user?.id, placeId]);
  // Coming back from a new story, a new card or the browser: show what changed, but never over something being typed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => navigation.addListener('focus', () => { if (w?.canManage && !busy && (!section || section === 'card')) void load(true); }), [navigation, w, busy, section]);
  // Every page starts from what is saved, so something typed and left on another page is never sent by accident.
  const open = (next: Section) => { if (w) fill(w); setError(''); setMessage(''); setSection(next); };
  const run = async (action: () => Promise<void>, done: string) => {
    if (!w?.canManage || busy) return; const valid = scope.capture(); setBusy(true); setError(''); setMessage('');
    try { await action(); if (!valid()) return; await load(true); if (valid()) { setSection(''); setMessage(done); } }
    catch (failure) { if (valid()) setError((failure as Error).message); } finally { if (valid()) setBusy(false); }
  };
  const save = (extra: { hours?: Record<string, string>; links?: Record<string, string> } = {}) => run(() => saveRestaurantDetails(supabase, placeId, { phone, website: full(website), description, ...extra }), 'Saved');
  const saveAbout = () => {
    const digits = phone.replace(/\D/g, '').length;
    if (phone.trim() && (!/^\+?[0-9 ().-]+$/.test(phone.trim()) || digits < 7 || digits > 15)) { setError('That phone number does not look right. Check it and try again.'); return; }
    if (!onSite(full(website))) { setError('Your website needs to start with https://'); return; }
    void save();
  };
  // The three basics always travel with a save, so say clearly when an old website address is what blocks it.
  const websiteBlocks = () => { if (onSite(full(website))) return false; setError('First fix your website under "Phone, website and description". It needs to start with https://'); return true; };
  const saveHours = () => {
    const tidy = Object.fromEntries(WEEK_DAYS.map(day => { const text = (hours[day] || '').trim(); return [day, ALWAYS.includes(text) ? text : text.replace(/\s/g, '').replace(/[–—]/g, '-').replace(/(^|[-,])(\d):/g, (_, before, digit) => `${before}0${digit}:`)]; }));
    const wrong = WEEK_DAYS.find(day => tidy[day] && !ALWAYS.includes(tidy[day]) && !TIMES.test(tidy[day]));
    if (wrong) { setError(`${copy(wrong)}: ${copy('Write the hours like 09:00-17:00.')}`); return; }
    if (!websiteBlocks()) void save({ hours: tidy });
  };
  const saveLinks = () => {
    const tidy = Object.fromEntries(RESTAURANT_LINKS.map(link => [link.key, full(links[link.key] || '')])), wrong = RESTAURANT_LINKS.find(link => !onSite(tidy[link.key], link.domain) || /\s/.test(tidy[link.key]));
    if (wrong) { setError(`${wrong.label}: ${copy('That link does not look right. Check it and try again.')}`); return; }
    if (!websiteBlocks()) void save({ links: tidy });
  };
  const visit = (url: string) => { setError(''); void Linking.openURL(url).catch(() => setError(url.startsWith('mailto:') ? 'No email app is set up. Write to support@tavvy.com.' : 'This could not be opened on your phone.')); };
  const web = (path: string) => visit('https://tavvy.com' + path);

  const problem = !!error && <Note>{copy(error)}</Note>, back = () => section ? !busy && open('') : navigation.goBack();
  const button = (press: () => void) => <Main text={copy(busy ? 'Saving…' : 'Save')} disabled={busy} onPress={press} />, lead = (text: string) => <View style={{ marginTop: -22, marginBottom: 20 }}><Hint>{text}</Hint></View>;
  if (loading || !user || !w) return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}><Title>{copy('Your restaurant')}</Title>
    {loading ? <Hint>{copy('Loading…')}</Hint> : !user ? <Main text={copy('Sign in')} onPress={() => navigation.navigate('Login', { returnTo: 'RestaurantWorkspace', returnParams: { placeId } })} />
      : isPlaceId(placeId) ? <>{problem}<Main text={copy('Try again')} onPress={() => void load()} /></> : <><Note>{copy('We could not load this place.')}</Note><Main text={copy('Find my restaurant')} onPress={() => navigation.navigate('ClaimBusiness', {})} /></>}</StepScreen>;

  const claim = w.claim, card = w.cards?.find(item => item.place_id === placeId), seePage = <Quiet text={copy('See the page people see')} onPress={() => navigation.navigate('PlaceDetails', { placeId })} />;
  if (!w.canManage) return <StepScreen step={0} of={0} scrollKey="claim" onBack={back}>
    <Title kicker={w.place.name}>{copy(!claim ? 'Is this your restaurant?' : claim.status === 'rejected' ? 'We need more proof' : 'We are checking that it is yours')}</Title>
    <Text style={{ color: c.text, fontSize: 17, lineHeight: 25, marginTop: -8 }}>{copy(!claim ? 'Ask to manage it. Once we confirm it is yours, you can edit the page.' : claim.status === 'rejected' ? 'We could not confirm that this restaurant is yours yet. Write to us and we will help.' : 'Your request is saved. You can edit the page once we confirm. Come back here to see the answer.')}</Text>
    {!!claim?.review_notes && <Note>{claim.review_notes}</Note>}
    {!!claim && <Hint>{[copy('Sent on {{date}}').replace('{{date}}', new Date(claim.created_at).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })), claim.business_email].filter(Boolean).join('\n')}</Hint>}{problem}
    {!claim ? <Main text={copy('Ask to manage this restaurant')} onPress={() => navigation.navigate('ClaimBusiness', { placeId })} /> : claim.status === 'rejected' ? <><Main text={copy('Send us an email')} onPress={() => visit('mailto:support@tavvy.com')} /><Quiet text={copy('Check again')} onPress={() => void load()} /></> : <Main text={copy('Check again')} onPress={() => void load()} />}{seePage}
  </StepScreen>;
  if (section === 'about') return <StepScreen step={0} of={0} scrollKey="about" onBack={back}><Title>{copy('Phone, website and description')}</Title>
    <Field label={copy('Phone')} autoComplete="tel" keyboardType="phone-pad" maxLength={32} value={phone} onChangeText={setPhone} /><Field label={copy('Website')} autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={2040} value={website} onChangeText={setWebsite} />
    <Field label={copy('About your restaurant')} multiline maxLength={2000} value={description} onChangeText={setDescription} />{problem}{button(saveAbout)}</StepScreen>;
  if (section === 'hours') return <StepScreen step={0} of={0} scrollKey="hours" onBack={back}><Title>{copy('Opening hours')}</Title>{lead(copy('Write the hours like 09:00-17:00. If you close in the middle of the day, use a comma: 12:00-15:00,17:00-22:00. Leave a day empty if you are not sure.'))}
    {!!w.place.hours && !WEEK_DAYS.some(day => hours[day]) && <Note>{copy('Your saved hours cannot be shown here. Saving this page replaces them.')}</Note>}
    {WEEK_DAYS.map(day => { const fixed = ALWAYS.includes(hours[day]), set = (value: string) => { setError(''); setHours(old => ({ ...old, [day]: value })); }; return <View key={day}><Heading>{copy(day)}</Heading>{!fixed && <Field accessibilityLabel={copy(day)} placeholder="09:00-17:00" autoCorrect={false} keyboardType="numbers-and-punctuation" maxLength={120} value={hours[day] || ''} onChangeText={set} />}<Chips><Chip text={copy('Closed')} on={hours[day] === 'Closed'} onPress={() => set(hours[day] === 'Closed' ? '' : 'Closed')} /><Chip text={copy('Open 24 hours')} on={hours[day] === 'Open 24 hours'} onPress={() => set(hours[day] === 'Open 24 hours' ? '' : 'Open 24 hours')} /></Chips></View>; })}
    {problem}{button(saveHours)}</StepScreen>;
  if (section === 'links') return <StepScreen step={0} of={0} scrollKey="links" onBack={back}><Title>{copy('Social and delivery links')}</Title>{lead(copy('Paste the link to your page on each one. Leave empty what you do not use.'))}
    {RESTAURANT_LINKS.map(link => <Field key={link.key} label={link.label} placeholder={`${link.domain}/…`} autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={2040} value={links[link.key] || ''} onChangeText={value => { setError(''); setLinks(old => ({ ...old, [link.key]: value })); }} />)}{problem}{button(saveLinks)}</StepScreen>;
  if (section === 'card') { const cards = w.cards?.filter(item => !item.place_id || item.place_id === placeId) || [];
    return <StepScreen step={0} of={0} scrollKey="card" onBack={back}><Title>{copy('Your restaurant’s card')}</Title>{lead(copy(cards.length ? 'Choose the card that belongs to this restaurant.' : 'Make a digital card for your restaurant, then come back here to connect it.'))}
      {cards.map(item => <Row key={item.id} role="radio" on={item.place_id === placeId} text={[item.full_name, !item.is_published && copy('Draft')].filter(Boolean).join(' · ')} onPress={() => { if (item.place_id !== placeId) void run(() => linkRestaurantCard(supabase, placeId, item.id), 'Your card is connected'); }} />)}{busy && <Hint>{copy('Saving…')}</Hint>}{problem}
      {cards.length ? <Quiet text={copy('Make a new card')} onPress={() => navigation.navigate('Menu', { screen: 'ECardNew' })} /> : <Main text={copy('Make a card')} onPress={() => navigation.navigate('Menu', { screen: 'ECardNew' })} />}</StepScreen>; }

  const item = (text: string, done: boolean | null, press: () => void, missing = copy('Not added yet')) => <TouchableOpacity accessibilityRole="button" accessibilityLabel={done === false ? `${text}. ${missing}` : text} onPress={press} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 18, backgroundColor: c.panel, marginBottom: 9 }}>
    <View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17, lineHeight: 23 }}>{text}</Text>{done === false && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21 }}>{missing}</Text>}</View>{done === true && <Ionicons name="checkmark-circle" size={21} color={c.link} />}<Ionicons name="chevron-forward" size={18} color={c.muted} /></TouchableOpacity>;
  const views = w.menu?.view_count, shares = w.menu?.share_count, number = (value: number) => value.toLocaleString(locale);
  return <StepScreen step={0} of={0} scrollKey="home" onBack={back}><Title>{w.place.name}</Title>{!!message && <View style={{ marginTop: -20, marginBottom: 14 }}><Note>{copy(message)}</Note></View>}{problem}
    {item(copy('Phone, website and description'), !!w.place.phone, () => open('about'))}
    {item(copy('Opening hours'), !!w.place.hours && Object.values(w.place.hours as object).some(Boolean), () => open('hours'))}
    {item(copy('Social and delivery links'), Object.values(w.links || {}).some(Boolean), () => open('links'))}
    {item(copy('Digital card'), !!card?.is_published, () => open('card'), card ? copy('Connected, but not published yet') : undefined)}
    {item(copy('Add a story'), (w.storyCount || 0) > 0, () => navigation.navigate('StoryUpload', { placeId, placeName: w.place.name, storyKind: 'owner_highlight' }))}
    <Heading>{copy('Edit on tavvy.com')}</Heading><View style={{ marginTop: -14, marginBottom: 14 }}><Hint>{copy('These open in your browser. Sign in there with the same account.')}</Hint></View>
    {item(copy('Menu'), !!w.menu?.is_active, () => web(`/place/${placeId}/menu-editor`))}
    {item(copy('Name, address and map'), null, () => web(`/app/business/${placeId}#profile`))}
    {item(copy('Photos and stories'), null, () => web(`/app/business/${placeId}/media`))}
    {item(copy('Settings for table orders'), null, () => web(`/place/${placeId}/ordering-settings`))}
    {item(copy('Kitchen orders'), null, () => web(`/place/${placeId}/dashboard`))}
    {views != null && <Hint>{[copy('Your menu was opened {{count}} times.').replace('{{count}}', number(views)), shares != null && copy('It was shared {{count}} times.').replace('{{count}}', number(shares))].filter(Boolean).join(' ')}</Hint>}
    <Main text={copy('See the page people see')} onPress={() => navigation.navigate('PlaceDetails', { placeId })} />
  </StepScreen>;
}
