/** Add a restaurant that is not on Tavvy yet: its name, where it is, how to reach you. */
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Chip, Chips, Field, Heading, Hint, Main, Note, Quiet, Row, StepScreen, Title, Toggle, useStepColors } from './steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useCatalogCopy } from '../hooks/useCatalogCopy';
import { useOwnerRequestScope } from '../hooks/useOwnerRequestScope';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { supabase } from '../lib/supabaseClient';
import { createRestaurantAndClaim, findRestaurantDuplicates, newRestaurantDraft, RESTAURANT_DRAFT_KEY, RESTAURANT_KINDS, RestaurantDraft, RestaurantDuplicate, submitRestaurantClaim, validateNewRestaurant } from '../lib/restaurantOwner';

const COUNTRIES = [['US', 'United States'], ['BR', 'Brazil'], ['CA', 'Canada'], ['MX', 'Mexico'], ['GB', 'United Kingdom'], ['PT', 'Portugal'], ['ES', 'Spain'], ['FR', 'France'], ['IT', 'Italy'], ['DE', 'Germany'], ['AU', 'Australia']];
export type Contact = { name: string; role: string; email: string; phone: string; accepted: boolean };
/** The same checks the server makes, said in plain words. Empty when everything is fine. */
export function contactProblem(contact: Contact) {
  const digits = contact.phone.replace(/\D/g, '').length;
  if (!contact.name.trim()) return 'Write your full name.';
  if (!contact.role.trim()) return 'Tell us if you are the owner or a manager.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email.trim())) return 'That email does not look right. Check it and try again.';
  if (!/^\+?[0-9 ().-]+$/.test(contact.phone.trim()) || digits < 7 || digits > 15) return 'That phone number does not look right. Check it and try again.';
  return contact.accepted ? '' : 'Turn on the switch to confirm that you can speak for this restaurant.';
}
export function ContactFields({ value, onChange }: { value: Contact; onChange: (change: Partial<Contact>) => void }) {
  const copy = useReleaseCopy();
  return <>
    <Field label={copy('Your full name')} autoComplete="name" maxLength={120} value={value.name} onChangeText={name => onChange({ name })} />
    <Heading>{copy('Your role')}</Heading><View style={{ marginBottom: 20 }}><Chips><Chip text={copy('Owner')} on={value.role === 'Owner'} onPress={() => onChange({ role: 'Owner' })} /><Chip text={copy('Manager')} on={value.role === 'Authorized manager'} onPress={() => onChange({ role: 'Authorized manager' })} /></Chips></View>
    <Field label={copy('Business email')} autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" maxLength={254} value={value.email} onChangeText={email => onChange({ email })} />
    <Field label={copy('Phone')} autoComplete="tel" keyboardType="phone-pad" maxLength={32} value={value.phone} onChangeText={phone => onChange({ phone })} />
    <Toggle title={copy('I can speak for this restaurant')} detail={copy('I am the owner or an authorized manager, and what I wrote is true.')} on={value.accepted} onChange={accepted => onChange({ accepted })} />
  </>;
}

export default function RestaurantCreateForm({ initialName, navigation, onCancel }: { initialName: string; navigation: any; onCancel: () => void }) {
  const { user } = useAuth(), copy = useReleaseCopy(), word = useCatalogCopy(), c = useStepColors(), scope = useOwnerRequestScope(user?.id || 'guest');
  const [draft, setDraft] = useState<RestaurantDraft>(() => newRestaurantDraft(initialName)), [ready, setReady] = useState(false), [step, setStep] = useState(0), [countries, setCountries] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [needsAccount, setNeedsAccount] = useState(false), [duplicates, setDuplicates] = useState<RestaurantDuplicate[] | null>(null), [selection, setSelection] = useState('');
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(RESTAURANT_DRAFT_KEY).then(raw => {
      if (!active) return;
      try {
        const saved = JSON.parse(raw || 'null'), same = !!saved?.draft && (!initialName || saved.draft.restaurantName.toLowerCase() === initialName.toLowerCase());
        if (same && Date.now() - saved.savedAt < 86400000) { setDraft({ ...newRestaurantDraft(initialName), ...saved.draft, accepted: false }); if (saved.step > 0 && saved.step < 3) setStep(saved.step); }
      } catch { /* A broken draft is ignored. */ }
    }).catch(() => {}).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (ready) AsyncStorage.setItem(RESTAURANT_DRAFT_KEY, JSON.stringify({ draft, step, savedAt: Date.now() })).catch(() => {}); }, [draft, step, ready]);
  useEffect(() => { if (!user) return; setNeedsAccount(false); setDraft(old => ({ ...old, email: old.email || user.email || '', name: old.name || String(user.user_metadata?.display_name || user.user_metadata?.full_name || '') })); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [user?.id, ready]);
  useEffect(() => { setBusy(false); setDuplicates(null); setSelection(''); }, [user?.id]);

  const change = (next: Partial<RestaurantDraft>) => { setDraft(old => ({ ...old, ...next })); setDuplicates(null); setSelection(''); setNeedsAccount(false); setError(''); };
  const finish = async (placeId: string) => { await AsyncStorage.removeItem(RESTAURANT_DRAFT_KEY).catch(() => {}); navigation.replace('RestaurantWorkspace', { placeId }); };
  const check = async () => {
    const problem = contactProblem(draft); if (problem) { setError(problem); return; }
    const valid = scope.capture(); setError('');
    try { validateNewRestaurant(draft); if (!user) { setNeedsAccount(true); return; } setBusy(true); const matches = await findRestaurantDuplicates(supabase, draft); if (!valid()) return; setDuplicates(matches); setSelection(matches.length ? '' : 'new'); }
    catch (failure) { if (valid()) setError((failure as Error).message); } finally { if (valid()) setBusy(false); }
  };
  const save = async () => {
    if (!user || !selection || busy) return; const valid = scope.capture(); setBusy(true); setError('');
    try {
      if (selection !== 'new') { await submitRestaurantClaim(supabase, { ...draft, placeId: selection }); if (valid()) await finish(selection); return; }
      const result = await createRestaurantAndClaim(supabase, draft, true); if (!valid()) return;
      if ('duplicates' in result) { setDuplicates(result.duplicates); setSelection(''); setError('We found a restaurant that looks the same. Choose it here, or go back and check the address.'); } else await finish(result.placeId);
    } catch (failure) { if (valid()) setError((failure as Error).message); } finally { if (valid()) setBusy(false); }
  };
  const back = () => { if (busy) return; setError(''); if (needsAccount) setNeedsAccount(false); else if (duplicates !== null) { setDuplicates(null); setSelection(''); } else if (step) setStep(step - 1); else onCancel(); };
  const next = () => {
    const problem = step === 0 ? (draft.restaurantName.trim() ? '' : 'Write the name of the restaurant.') : !draft.street.trim() || !draft.city.trim() ? 'Write the street address and the city.' : /^[A-Za-z]{2}$/.test(draft.country.trim()) ? '' : 'Choose your country, or write its two-letter code.';
    setError(problem); if (!problem) setStep(step + 1);
  };
  const auth = { returnTo: 'ClaimBusiness', returnParams: { createRestaurant: true, restaurantName: draft.restaurantName }, context: 'restaurant' };
  const address = [draft.street, draft.city, draft.region, draft.postcode, draft.country].filter(Boolean).join(', '), country = COUNTRIES.find(item => item[0] === draft.country);
  const problem = !!error && <Note>{copy(error)}</Note>;
  if (!ready) return <StepScreen step={0} of={0} onBack={onCancel}><Hint>{copy('Loading…')}</Hint></StepScreen>;
  if (needsAccount) return <StepScreen step={3} of={3} scrollKey="account" onBack={back}><Title>{copy('Sign in to finish')}</Title><Hint>{copy('Your form is saved on this phone. Create an account or sign in, then come back here.')}</Hint><Main text={copy('Create an account')} onPress={() => navigation.navigate('SignUp', auth)} /><Quiet text={copy('Sign in')} onPress={() => navigation.navigate('Login', auth)} /></StepScreen>;
  if (duplicates !== null) return <StepScreen step={3} of={3} scrollKey="same" onBack={back}>
    <Title>{copy(duplicates.length ? 'Is this your restaurant?' : 'Ready to add your restaurant')}</Title>
    {duplicates.map(place => <Row key={place.id} role="radio" text={[place.name, [place.street, place.city, place.region].filter(Boolean).join(', ')].filter(Boolean).join('\n')} on={selection === place.id} onPress={() => setSelection(place.id)} />)}
    {duplicates.length ? duplicates.some(place => place.exactAddress) ? <Hint>{copy('Not yours? Go back and check the address.')}</Hint> : <Row role="radio" text={copy('No, mine is at a different address')} on={selection === 'new'} onPress={() => setSelection('new')} />
      : <View style={{ backgroundColor: c.panel, borderRadius: 20, padding: 18, gap: 4 }}><Text style={{ color: c.text, fontSize: 18, lineHeight: 24, fontWeight: '700' }}>{draft.restaurantName}</Text><Text style={{ color: c.muted, fontSize: 16, lineHeight: 22 }}>{address}</Text></View>}
    <Hint>{copy('We check every request. You can edit the page once we confirm that the restaurant is yours.')}</Hint>{problem}
    <Main text={copy(busy ? 'Saving…' : selection === 'new' ? 'Add my restaurant' : 'Ask to manage this restaurant')} disabled={busy || !selection} onPress={() => void save()} />
  </StepScreen>;
  return <StepScreen step={step + 1} of={3} scrollKey={String(step)} onBack={back}>
    {step === 0 && <><Title>{copy('What is your restaurant called?')}</Title><Field accessibilityLabel={copy('Restaurant name')} placeholder={copy('Restaurant name')} maxLength={160} value={draft.restaurantName} onChangeText={restaurantName => change({ restaurantName })} /><Heading>{copy('What kind of place is it?')}</Heading><Chips>{RESTAURANT_KINDS.map(kind => <Chip key={kind} text={word(kind)} on={draft.kind === kind} onPress={() => change({ kind })} />)}</Chips></>}
    {step === 1 && <><Title>{copy('Where is it?')}</Title>
      <Field label={copy('Street address')} autoComplete="street-address" maxLength={200} value={draft.street} onChangeText={street => change({ street })} /><Field label={copy('City')} maxLength={100} value={draft.city} onChangeText={city => change({ city })} />
      <Field label={copy('State or region')} maxLength={100} value={draft.region} onChangeText={region => change({ region })} /><Field label={copy('ZIP or postal code')} autoComplete="postal-code" maxLength={20} value={draft.postcode} onChangeText={postcode => change({ postcode })} />
      <Heading>{copy('Country')}</Heading>
      {countries ? <>{COUNTRIES.map(([code, name]) => <Row key={code} role="radio" text={copy(name)} on={draft.country === code} onPress={() => { change({ country: code }); setCountries(false); }} />)}<Row role="radio" text={copy('Another country')} on={!country} onPress={() => { if (country) change({ country: '' }); setCountries(false); }} /></> : <Row text={copy(country ? country[1] : 'Another country')} onPress={() => setCountries(true)} />}
      {!country && !countries && <Field label={copy('Two-letter country code')} autoCapitalize="characters" autoCorrect={false} maxLength={2} value={draft.country} onChangeText={code => change({ country: code.toUpperCase() })} />}</>}
    {step === 2 && <><Title>{copy('How can we reach you?')}</Title><View style={{ marginTop: -22, marginBottom: 20 }}><Hint>{copy('We only use this to check that the restaurant is yours. It never shows on the page.')}</Hint></View><ContactFields value={draft} onChange={change} /></>}
    {problem}<Main text={copy(busy ? 'Checking…' : step < 2 ? 'Next' : 'Continue')} disabled={busy} onPress={() => step < 2 ? next() : void check()} />
  </StepScreen>;
}
