/** Bring your restaurant to Tavvy: find it, tell us who you are, wait for our check. */
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import RestaurantCreateForm, { Contact, ContactFields, contactProblem } from '../components/RestaurantCreateForm';
import { Field, Heading, Hint, Main, Note, Quiet, Row, StepScreen, Title } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { canManageRestaurant, getRestaurantWorkspace, isPlaceId, OWNER_CLAIM_COLUMNS, OwnerClaim, OwnerPlace, submitRestaurantClaim } from '../lib/restaurantOwner';
import { supabase } from '../lib/supabaseClient';

const COLUMNS = 'id,name,street,city,region';
const where = (place: OwnerPlace) => [place.street, place.city, place.region].filter(Boolean).join(', ');
const lines = (...parts: string[]) => parts.filter(Boolean).join('\n');

export default function ClaimBusinessScreen({ navigation, route }: any) {
  const { user } = useAuth(), copy = useReleaseCopy(), params = route?.params || {}, placeId = typeof params.placeId === 'string' ? params.placeId : '', known = isPlaceId(placeId);
  const [place, setPlace] = useState<OwnerPlace | null>(null), [claimsData, setClaims] = useState<OwnerClaim[]>([]), [claimsFor, setClaimsFor] = useState(''), [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState<string>(params.restaurantName || ''), [results, setResults] = useState<OwnerPlace[]>([]), [searched, setSearched] = useState(false);
  const [contact, setContact] = useState<Contact>({ name: '', role: '', email: '', phone: '', accepted: false }), [busy, setBusy] = useState(false), [error, setError] = useState(''), [lost, setLost] = useState(false);
  const claims = user?.id === claimsFor ? claimsData : [];
  useEffect(() => {
    let live = true; setPlace(null); setLost(false); setError(''); if (!known) return;
    supabase.from('places').select(COLUMNS).eq('id', placeId).maybeSingle().then(({ data, error: failure }) => { if (!live) return; if (failure || !data) setLost(true); else setPlace(data); });
    return () => { live = false; };
  }, [placeId, known, attempt]);
  useEffect(() => {
    let live = true; if (!user) return;
    setContact(old => ({ ...old, email: old.email || user.email || '' }));
    if (known) getRestaurantWorkspace(supabase, placeId).then(workspace => { if (live && workspace.claim) navigation.replace('RestaurantWorkspace', { placeId }); }).catch(() => { if (live) setError('We could not check if you already asked for this restaurant. Please try again.'); });
    else supabase.from('pro_business_claims').select(OWNER_CLAIM_COLUMNS).eq('user_id', user.id).eq('claim_kind', 'restaurant').order('created_at', { ascending: false }).then(({ data, error: failure }) => { if (!live) return; if (failure) setError('Your restaurants could not load. Please try again.'); else { setClaims((data || []) as OwnerClaim[]); setClaimsFor(user.id); } });
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, placeId, attempt]);
  const search = async () => {
    const words = query.trim(); if (words.length < 2 || busy) return;
    setBusy(true); setError(''); setSearched(false); setResults([]);
    try { const { data, error: failure } = await supabase.from('places').select(COLUMNS).ilike('name', `%${words.replace(/[\\%_]/g, '\\$&')}%`).order('name').limit(30); if (failure) throw failure; setResults(data || []); setSearched(true); }
    catch { setError('Search is not working right now. Please try again.'); } finally { setBusy(false); }
  };
  const submit = async () => {
    const problem = contactProblem(contact); setError(problem); if (problem || busy) return;
    setBusy(true);
    try { await submitRestaurantClaim(supabase, { placeId, ...contact }); navigation.replace('RestaurantWorkspace', { placeId }); }
    catch (failure) { setError((failure as Error).message); } finally { setBusy(false); }
  };
  const auth = { returnTo: 'ClaimBusiness', returnParams: { placeId }, context: 'restaurant' }, back = () => navigation.goBack(), problem = !!error && <Note>{copy(error)}</Note>;
  const status = (claim: OwnerClaim) => copy(canManageRestaurant(claim) ? 'Ready to edit' : claim.status === 'rejected' ? 'We need more proof' : 'We are checking it');

  if (params.createRestaurant) return <RestaurantCreateForm initialName={params.restaurantName || query} navigation={navigation} onCancel={() => navigation.setParams({ createRestaurant: false })} />;
  if (known && !place) return <StepScreen step={0} of={0} onBack={back}>{lost ? <><Note>{copy('We could not load this place.')}</Note><Main text={copy('Try again')} onPress={() => setAttempt(attempt + 1)} /><Quiet text={copy('Find my restaurant')} onPress={() => navigation.setParams({ placeId: '' })} /></> : <Hint>{copy('Loading…')}</Hint>}</StepScreen>;
  if (known && place) return <StepScreen step={0} of={0} scrollKey="ask" onBack={back}>
    <Title kicker={where(place)}>{copy('Is {{name}} yours?').replace('{{name}}', () => place.name)}</Title>
    {!user ? <><Hint>{copy('Create an account or sign in to ask for this restaurant. We will bring you back here.')}</Hint><Main text={copy('Create an account')} onPress={() => navigation.navigate('SignUp', auth)} /><Quiet text={copy('Sign in')} onPress={() => navigation.navigate('Login', auth)} /></>
      : <><View style={{ marginTop: -22, marginBottom: 20 }}><Hint>{copy('We only use this to check that the restaurant is yours. It never shows on the page.')}</Hint></View><ContactFields value={contact} onChange={next => { setError(''); setContact(old => ({ ...old, ...next })); }} />{problem}<Main text={copy(busy ? 'Sending…' : 'Ask to manage this restaurant')} disabled={busy} onPress={() => void submit()} /><Hint center>{copy('You can edit the page once we confirm that the restaurant is yours.')}</Hint></>}
  </StepScreen>;
  return <StepScreen step={0} of={0} scrollKey="find" onBack={back}>
    <Title>{copy('Bring your restaurant to Tavvy')}</Title>
    {claims.length > 0 && <><Heading>{copy('Your restaurants')}</Heading>{claims.map(claim => <Row key={claim.id} text={lines(claim.business_name, status(claim))} onPress={() => navigation.navigate('RestaurantWorkspace', { placeId: claim.place_id })} />)}<Heading>{copy('Find another restaurant')}</Heading></>}
    <Field label={claims.length ? undefined : copy('Restaurant name')} accessibilityLabel={copy('Restaurant name')} placeholder={copy('Your restaurant’s name')} maxLength={120} returnKeyType="search" value={query} onChangeText={text => { setQuery(text); setSearched(false); setResults([]); }} onSubmitEditing={() => void search()} />
    {results.map(item => <Row key={item.id} text={lines(item.name, where(item))} onPress={() => navigation.push('ClaimBusiness', { placeId: item.id, placeName: item.name })} />)}{problem}
    {searched ? <><Hint>{copy(results.length ? 'Is yours not in the list?' : 'It is not on Tavvy yet. You can add it now.')}</Hint><Main text={copy('Add my restaurant')} onPress={() => navigation.setParams({ createRestaurant: true, restaurantName: query.trim() })} /></>
      : <Main text={copy(busy ? 'Searching…' : 'Find my restaurant')} disabled={busy || query.trim().length < 2} onPress={() => void search()} />}
    {!user && <Quiet text={copy('Already asked? Sign in')} onPress={() => navigation.navigate('Login', auth)} />}
  </StepScreen>;
}
