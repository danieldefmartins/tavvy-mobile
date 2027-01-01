/** Add anything people can review: what it is, where it is, what it is called. Sign-in is only needed at the end. Same as the website. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Chip, Chips, Done, Field, Heading, Hint, Main, Note, Quiet, Row, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import WhenField from '../components/steps/WhenField';
import { useAuth } from '../contexts/AuthContext';
import { useCatalogCopy } from '../hooks/useCatalogCopy';
import { ContentSubtype, ContentType, useDrafts } from '../hooks/useDrafts';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { EDITABLE_PLACE_FIELDS, findPlacesAtAddress, PlaceAtAddress, submitEditSuggestion } from '../lib/addPlaceFlow';
import { BUSINESS_CATEGORIES } from '../lib/businessCategories';
import { addressAt, FoundAddress, searchAddress } from '../lib/geoSearch';
import { supabase } from '../lib/supabaseClient';

type Kind = { id: string; type: ContentType; subtype: ContentSubtype | null; label: string; hint?: string; icon: any };
type Step = 'kind' | 'where' | 'name' | 'done' | 'fix' | 'fixed';
const KINDS: Kind[] = [
  { id: 'place', type: 'business', subtype: 'physical', label: 'A place people visit', hint: 'Restaurant, shop, hotel, park, ride…', icon: 'storefront-outline' },
  { id: 'service', type: 'business', subtype: 'service', label: 'A business that comes to you', hint: 'Plumber, cleaner, dog walker…', icon: 'home-outline' },
  { id: 'truck', type: 'business', subtype: 'on_the_go', label: 'A food truck or mobile stand', icon: 'fast-food-outline' },
  { id: 'event', type: 'event', subtype: null, label: 'An event', icon: 'calendar-outline' },
  { id: 'camp', type: 'rv_campground', subtype: 'campground', label: 'An RV park or campground', icon: 'bonfire-outline' },
];
const QUICK: Kind[] = ([['restroom', 'Restroom', 'man-outline'], ['parking', 'Parking', 'car-outline'], ['atm', 'ATM', 'card-outline'], ['water_fountain', 'Water fountain', 'water-outline'], ['pet_relief', 'Pet relief area', 'paw-outline'], ['photo_spot', 'Photo spot', 'camera-outline']] as const).map(([id, label, icon]) => ({ id, label, icon, type: 'quick_add' as ContentType, subtype: id as ContentSubtype }));
const POPULAR: Record<string, string[]> = { place: ['Restaurant', 'Coffee Shop', 'Hotel', 'Park', 'Bar', 'Hair Salon', 'Gym', 'Museum'], service: ['Plumber', 'Electrician', 'Handyman', 'Cleaning Service', 'Landscaping', 'Dog Walker'] };
const EMPTY = { kind: '', address: null as FoundAddress | null, name: '', category: '', start: '', end: '', description: '', phone: '', website: '', email: '', instagram: '', facebook: '', photos: [] as string[] };
type Form = typeof EMPTY;
const DRAFT = '@tavvy_add_form';
const kindOf = (id: string) => [...KINDS, ...QUICK].find(kind => kind.id === id);

export default function UniversalAddScreenV3() {
  const copy = useReleaseCopy(), word = useCatalogCopy(), c = useStepColors(), navigation = useNavigation<any>(), route = useRoute<any>(), { user } = useAuth();
  const { universeId, universeName, placeType, kind: wanted, continue: resumed } = route.params || {};
  const drafts = useDrafts({ universe_id: universeId, universe_place_type: placeType });
  const [step, setStep] = useState<Step>('kind'), [form, setForm] = useState<Form>(EMPTY), [ready, setReady] = useState(false), [more, setMore] = useState(false);
  const [text, setText] = useState(''), [found, setFound] = useState<FoundAddress[]>([]), [none, setNone] = useState(false), [locating, setLocating] = useState(false), [here, setHere] = useState<PlaceAtAddress[]>([]), [checking, setChecking] = useState(false);
  const [categoryText, setCategoryText] = useState(''), [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), working = useRef(false);
  const [fixing, setFixing] = useState<PlaceAtAddress | null>(null), [fixes, setFixes] = useState<Record<string, string>>({}), [fixNote, setFixNote] = useState('');
  const update = (change: Partial<Form>) => setForm(value => ({ ...value, ...change }));
  const kind = kindOf(form.kind), service = kind?.id === 'service', quick = kind?.type === 'quick_add', needsCategory = kind?.type === 'business' && kind.id !== 'truck' && !placeType;

  // Answers live on this phone until the end, so signing in or closing the app never loses them.
  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(DRAFT).then(raw => raw && JSON.parse(raw)).catch(() => null).then(saved => {
      if (!active) return;
      if (saved?.form && (saved.universeId || '') === (universeId || '')) { setForm({ ...EMPTY, ...saved.form }); setText(saved.form.address?.label || ''); if (universeId) setStep('where'); }
      else if (universeId) { setForm({ ...EMPTY, kind: 'place' }); setStep('where'); }
      if (!universeId && !resumed && wanted && kindOf(wanted) && saved?.form?.kind !== wanted) { setForm({ ...EMPTY, kind: wanted }); setText(''); setStep('where'); }
      setReady(true);
    });
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (ready && resumed && user && kindOf(form.kind) && form.address) setStep(fixing ? 'fix' : 'name');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, resumed, user?.id]);
  useEffect(() => { if (!ready) return; void (step === 'done' ? AsyncStorage.removeItem(DRAFT) : form.kind ? AsyncStorage.setItem(DRAFT, JSON.stringify({ form, universeId })) : Promise.resolve()).catch(() => {}); }, [form, step, ready, universeId]);
  useEffect(() => {
    if (step !== 'where' || text.trim().length < 3 || text === form.address?.label) { setFound([]); setNone(false); return; }
    const stop = new AbortController(), timer = setTimeout(() => { searchAddress(text, stop.signal).then(list => { setFound(list); setNone(!list.length); }).catch(() => { if (!stop.signal.aborted) { setFound([]); setNone(true); } }); }, 350);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [text, step, form.address]);
  const categories = useMemo(() => {
    const words = categoryText.trim().toLowerCase();
    if (words) { const hit = BUSINESS_CATEGORIES.filter(item => `${item} ${word(item)}`.toLowerCase().includes(words)); return [...hit.filter(item => item.toLowerCase().startsWith(words)), ...hit.filter(item => !item.toLowerCase().startsWith(words))].slice(0, 9); }
    // "Joe's Pizza" already says what it is, so offer that first.
    const name = ` ${form.name.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `, guessed = BUSINESS_CATEGORIES.filter(item => item !== 'Other' && name.includes(` ${item.toLowerCase()} `));
    return [...new Set([...guessed, ...(POPULAR[form.kind] || POPULAR.place)])].slice(0, 8);
  }, [categoryText, form.name, form.kind, word]);

  const go = (next: Step) => { setProblem(''); setStep(next); };
  const openPlace = (placeId: string) => navigation.navigate('PlaceDetails', { placeId });
  const pickKind = (next: Kind) => { update({ kind: next.id, category: next.id === form.kind ? form.category : '' }); setHere([]); go('where'); };
  const pickAddress = async (address: FoundAddress) => {
    setText(address.label); setFound([]); setNone(false); setHere([]); update({ address });
    // Picking a named spot on the map already answers the next question.
    const named = (known: PlaceAtAddress[]) => { if (address.place && !known.some(item => item.name.toLowerCase() === address.place!.toLowerCase())) setForm(value => ({ ...value, name: value.name || address.place! })); };
    if (kind?.type !== 'business' || service) { if (kind?.type === 'rv_campground') named([]); go('name'); return; }
    setChecking(true); const matches = await findPlacesAtAddress({ latitude: address.latitude, longitude: address.longitude, street: address.line1, city: address.city }).catch(() => []);
    setChecking(false); named(matches); setHere(matches.slice(0, 4)); if (!matches.length) go('name');
  };
  const locate = async () => {
    setProblem(''); setLocating(true);
    try { if ((await Location.requestForegroundPermissionsAsync()).status !== 'granted') throw new Error('denied'); const { coords } = await Location.getCurrentPositionAsync({ mayShowUserSettingsDialog: false, accuracy: Location.Accuracy.Balanced }), address = await addressAt(coords.latitude, coords.longitude); setLocating(false); void pickAddress(address); }
    catch { setLocating(false); setProblem('We could not find where you are. Type the address instead.'); }
  };
  const signIn = () => navigation.navigate('Login', { returnTo: route.name, returnParams: { ...(route.params || {}), continue: true } });
  const addPhotos = async () => {
    setProblem('');
    try { const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.8, allowsMultipleSelection: true, selectionLimit: 10 - form.photos.length }); if (!result.canceled) setForm(value => ({ ...value, photos: [...value.photos, ...result.assets.map(asset => asset.uri)].slice(0, 10) })); }
    catch { setProblem('Allow photo access in Settings to add photos.'); }
  };
  const resume = () => {
    const draft = drafts.pendingDraft; if (!draft) return;
    const known = draft.data || {}, subtype = draft.content_subtype || '';
    const id = QUICK.find(item => item.id === subtype)?.id || KINDS.find(item => item.type === draft.content_type && (item.subtype === subtype || item.type !== 'business'))?.id || (draft.content_type ? 'place' : '');
    const address = Number.isFinite(draft.latitude as number) && Number.isFinite(draft.longitude as number) ? { line1: draft.address_line1 || '', city: draft.city || '', state: draft.region || '', zip: draft.postal_code || '', country: draft.country || '', label: draft.formatted_address || draft.address_line1 || draft.city || '', latitude: draft.latitude as number, longitude: draft.longitude as number } : null;
    drafts.resumeDraft(draft); setText(address?.label || '');
    setForm({ ...EMPTY, kind: id, address, name: known.name || '', category: BUSINESS_CATEGORIES.find(item => item.toLowerCase() === known.tavvy_category) || '', start: known.start_datetime || '', end: known.end_datetime || '', description: known.description || '', phone: known.phone || '', website: known.website || '', email: known.email || '', instagram: known.instagram || '', facebook: known.facebook || '', photos: draft.photos || [] });
    go(!id ? 'kind' : address ? 'name' : 'where');
  };
  const submit = async () => {
    if (!kind || !form.address || working.current) return;
    if (form.end && form.end <= form.start) { setProblem('The end is before the start.'); return; }
    if (!user) { signIn(); return; }
    working.current = true; setBusy(true); setProblem('');
    try {
      const a = form.address, clean = (value: string) => value.trim() || undefined, website = clean(form.website);
      const location = { latitude: service ? null : a.latitude, longitude: service ? null : a.longitude, address_line1: service ? undefined : clean(a.line1), city: clean(a.city), region: clean(a.state), postal_code: clean(a.zip), country: a.country || 'USA', formatted_address: a.place ? a.label.slice(a.place.length + 2) : a.label };
      if (!drafts.currentDraft && !await drafts.createDraft(location as any)) throw new Error('draft not saved');
      const saved = await drafts.updateDraft({ ...location, address_line1: location.address_line1 || null, content_type: kind.type, ...(kind.subtype ? { content_subtype: kind.subtype } : {}), photos: form.photos, cover_photo: form.photos[0] || null, status: 'draft_review', current_step: 6,
        data: { name: form.name.trim() || kind.label, description: clean(form.description), tavvy_category: kind.id === 'truck' ? 'food truck' : form.category.toLowerCase() || undefined, phone: clean(form.phone), email: clean(form.email), website: website && !/^https?:\/\//i.test(website) ? `https://${website}` : website, instagram: clean(form.instagram), facebook: clean(form.facebook),
          ...(service ? { has_physical_location: false, service_area: a.label } : {}), ...(kind.type === 'event' ? { start_datetime: form.start, end_datetime: form.end || undefined } : {}) } } as any, true);
      if ((saved as unknown) === false) throw new Error('draft not saved');
      const result = await drafts.submitDraft(); if (!result.success) throw new Error(result.error);
      await AsyncStorage.removeItem(DRAFT).catch(() => {}); go('done');
      if (result.final_table === 'tavvy_places') { const { data } = await supabase.from('places').select('id').eq('source_type', 'user').eq('source_id', result.final_id).maybeSingle(); if (data?.id) openPlace(data.id); }
    } catch (failure) { console.warn('[add place]', failure); setProblem('It could not be added. Everything you wrote is still here.'); }
    finally { working.current = false; setBusy(false); }
  };
  const sendFix = async () => {
    if (!fixing || working.current) return; if (!user) { signIn(); return; }
    if (!EDITABLE_PLACE_FIELDS.some(({ key }) => (fixes[key] || '').trim() && (fixes[key] || '').trim() !== String(fixing[key] || '').trim())) { setProblem('Change at least one detail first.'); return; }
    working.current = true; setBusy(true); setProblem('');
    try { await submitEditSuggestion({ placeId: fixing.id, userId: user.id, current: fixing, proposed: fixes, reason: fixNote }); await AsyncStorage.removeItem(DRAFT).catch(() => {}); go('fixed'); }
    catch (failure) { console.warn('[suggest changes]', failure); setProblem('Your changes were not sent. Please try again.'); }
    finally { working.current = false; setBusy(false); }
  };
  const leave = () => navigation.canGoBack?.() ? navigation.goBack() : navigation.navigate('Home');
  const back = () => { if (step === 'fix' || step === 'name') go('where'); else if (step === 'where' && !universeId) go('kind'); else leave(); };
  const restart = () => { setForm({ ...EMPTY, kind: universeId ? 'place' : '' }); setText(''); setHere([]); setCategoryText(''); setMore(false); go(universeId ? 'where' : 'kind'); };
  const complete = !!form.address && (quick || !!form.name.trim()) && (!needsCategory || !!form.category) && (kind?.type !== 'event' || !!form.start);
  const card = (key: string, icon: React.ReactNode, title: string, detail: string, open: () => void) => <TouchableOpacity key={key} accessibilityRole="button" onPress={open} style={[s.card, { backgroundColor: c.panel }]}><View style={[s.square, { backgroundColor: c.tint }]}>{icon}</View><View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17, fontWeight: '600' }}>{title}</Text>{!!detail && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 20, marginTop: 2 }}>{detail}</Text>}</View><Ionicons name="chevron-forward" size={18} color={c.muted} /></TouchableOpacity>;
  const glyph = (name: any) => <Ionicons name={name} size={23} color={c.link} />;
  const more1 = (key: 'phone' | 'website' | 'email' | 'instagram' | 'facebook', label: string, keyboardType: any = 'default') => <Field label={copy(label)} keyboardType={keyboardType} autoCapitalize="none" maxLength={300} value={form[key]} onChangeText={value => update({ [key]: value })} />;

  if (!ready) return <StepScreen step={0} of={0} onClose={leave}><ActivityIndicator color={c.accent} style={{ marginTop: 60 }} /></StepScreen>;
  if (step === 'done') return <StepScreen step={0} of={0} onClose={leave}><Done title={copy('It is on Tavvy')} detail={copy('Thank you. You just helped the next person who looks for it.')} button={copy('Add another')} onPress={restart} /></StepScreen>;
  if (step === 'fixed' && fixing) return <StepScreen step={0} of={0} onClose={leave}><Done title={copy('Thanks, your changes were sent')} detail={copy('They will show on Tavvy after a quick check.')} button={copy('Open the place')} onPress={() => openPlace(fixing.id)} /><Quiet text={copy('Add another')} onPress={restart} /></StepScreen>;
  return <StepScreen step={step === 'kind' ? 1 : step === 'name' ? 3 : 2} of={3} onBack={back} onClose={leave} scrollKey={step}>
    {step === 'kind' && <><Title>{copy('What are you adding?')}</Title>
      {kind && (form.name || form.address) ? card('go', glyph(kind.icon), copy('Finish what you started'), form.name || form.address?.label || '', () => go(form.address ? 'name' : 'where')) : drafts.pendingDraft && card('old', glyph('navigate-outline'), copy('Finish what you started'), drafts.pendingDraft.data?.name || drafts.pendingDraft.formatted_address || '', resume)}
      {KINDS.map(item => card(item.id, glyph(item.icon), copy(item.label), item.hint ? copy(item.hint) : '', () => pickKind(item)))}
      <Heading>{copy('Something quick')}</Heading><Chips>{QUICK.map(item => <Chip key={item.id} text={copy(item.label)} onPress={() => pickKind(item)} />)}</Chips></>}
    {step === 'where' && kind && <><Title kicker={universeName || copy(kind.label)}>{copy('Where is it?')}</Title>
      <Field accessibilityLabel={copy(service ? 'City or ZIP code' : 'Street address or place')} placeholder={copy(service ? 'City or ZIP code' : 'Street address or place')} autoCorrect={false} value={text} onChangeText={value => { setText(value); setHere([]); if (form.address) update({ address: null }); }} />
      {!text && <Row icon="navigate-outline" text={copy(locating ? 'Loading…' : 'Use where I am now')} onPress={() => { if (!locating) void locate(); }} />}
      {found.map(item => <Row key={item.label} icon="location-outline" text={item.label} onPress={() => void pickAddress(item)} />)}
      {none && <Hint>{copy('Nothing found. Try the street and city.')}</Hint>}{checking && <ActivityIndicator color={c.accent} />}{!!problem && <Note>{copy(problem)}</Note>}
      {!!here.length && <><Heading>{copy('Already on Tavvy here')}</Heading>{here.map(place => <View key={place.id}>{card(place.id, place.cover_image_url ? <Image source={{ uri: place.cover_image_url }} style={s.photo} /> : glyph('storefront-outline'), place.name, place.street || place.city || '', () => openPlace(place.id))}<Quiet text={copy('Fix details')} onPress={() => { setFixing(place); setFixes(Object.fromEntries(EDITABLE_PLACE_FIELDS.map(({ key }) => [key, String(place[key] || '')]))); setFixNote(''); go('fix'); }} /></View>)}</>}
      {form.address && !checking && <Main text={copy(here.length ? 'No, it is a new place' : 'Continue')} onPress={() => go('name')} />}</>}
    {step === 'name' && kind && <><Title kicker={form.address?.label}>{quick ? copy(kind.label) : copy('What is it called?')}</Title>
      <Field accessibilityLabel={copy(quick ? 'Name (optional)' : 'What is it called?')} placeholder={copy(quick ? 'Name (optional)' : 'Name')} maxLength={160} value={form.name} onChangeText={name => update({ name })} />
      {kind.type === 'event' && <><WhenField label={copy('When does it start?')} value={form.start} onChange={start => update({ start })} />{!!form.start && <WhenField label={copy('When does it end? (optional)')} value={form.end} from={form.start} onChange={end => update({ end })} />}</>}
      {needsCategory && <><Heading>{copy('What kind of place is it?')}</Heading>{form.category ? <Chips><Chip on text={`${word(form.category)}  ×`} onPress={() => update({ category: '' })} /></Chips> : <><Field accessibilityLabel={copy('What kind of place is it?')} placeholder={copy('Pizza, dentist, playground…')} autoCorrect={false} value={categoryText} onChangeText={setCategoryText} /><Chips>{categories.map(item => <Chip key={item} text={word(item)} onPress={() => { update({ category: item }); setCategoryText(''); }} />)}{!categories.length && <Chip text={copy('Something else')} onPress={() => { update({ category: 'Other' }); setCategoryText(''); }} />}</Chips></>}</>}
      <Heading>{copy('Photos')}</Heading><View style={s.photos}>{form.photos.map(uri => <View key={uri} style={s.shot}><Image source={{ uri }} style={s.fill} /><TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Remove photo')} onPress={() => update({ photos: form.photos.filter(item => item !== uri) })} style={s.remove}><Ionicons name="close" size={18} color="#fff" /></TouchableOpacity></View>)}{form.photos.length < 10 && <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Add photos')} onPress={() => void addPhotos()} style={[s.shot, s.add, { borderColor: c.muted + '66' }]}><Ionicons name="add" size={28} color={c.link} /></TouchableOpacity>}</View>
      {!more ? <Quiet text={copy('More details (optional)')} onPress={() => setMore(true)} /> : <><Heading>{copy('More details (optional)')}</Heading><Field label={copy('Description')} multiline maxLength={2000} value={form.description} onChangeText={description => update({ description })} />{kind.type === 'business' && <>{more1('phone', 'Phone', 'phone-pad')}{more1('website', 'Website', 'url')}{more1('email', 'Email', 'email-address')}{more1('instagram', 'Instagram')}{more1('facebook', 'Facebook')}</>}</>}
      {!!problem && <Note>{copy(problem)}</Note>}<Main text={copy(busy ? 'Saving…' : user ? 'Add to Tavvy' : 'Sign in and add it')} disabled={!complete || busy} onPress={() => void submit()} /></>}
    {step === 'fix' && fixing && <><Title kicker={fixing.name}>{copy('Fix details')}</Title>{EDITABLE_PLACE_FIELDS.map(({ key, label }) => <Field key={key} label={copy(label)} maxLength={300} keyboardType={key === 'phone' ? 'phone-pad' : 'default'} value={fixes[key] || ''} onChangeText={value => setFixes(old => ({ ...old, [key]: value }))} />)}
      <Field label={copy('Anything else we should know?')} multiline maxLength={500} value={fixNote} onChangeText={setFixNote} />{!!problem && <Note>{copy(problem)}</Note>}<Main text={copy(busy ? 'Sending…' : 'Send changes')} disabled={busy} onPress={() => void sendFix()} /></>}
  </StepScreen>;
}
const s = StyleSheet.create({ card: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 9 }, square: { width: 46, height: 46, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, photo: { width: 46, height: 46 }, photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, shot: { width: 92, height: 92, borderRadius: 18, overflow: 'hidden' }, fill: { width: '100%', height: '100%' }, add: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' }, remove: { position: 'absolute', top: 5, right: 5, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,.6)', alignItems: 'center', justifyContent: 'center' } });
