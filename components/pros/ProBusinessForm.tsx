/** Joining as a pro and editing the business are the same short form. */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import AreaField from './AreaField';
import ServicePicker, { Service } from './ServicePicker';
import { Chip, Chips, Field, Heading, Main, Note, Quiet, Row, StepScreen, Title, Toggle, useStepColors } from '../steps/StepScreen';
import { useAuth } from '../../contexts/AuthContext';
import { useCatalogCopy } from '../../hooks/useCatalogCopy';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { IAP_ENABLED } from '../../lib/iapConfig';
import { FoundAddress } from '../../lib/geoSearch';
import { supabase } from '../../lib/supabaseClient';

const DRAFT = '@tavvy_pro_join';
const EMPTY = { trade: '', tradeName: '', tradeId: '', business_name: '', phone: '', email: '', description: '', years: '', license: '', insured: false, radius: '25', specialties: [] as string[], area: null as FoundAddress | null, areaText: '' };
export default function ProBusinessForm({ mode, navigation }: { mode: 'join' | 'edit'; navigation: any }) {
  const copy = useReleaseCopy(), word = useCatalogCopy(), c = useStepColors(), { user } = useAuth();
  const [form, setForm] = useState(EMPTY), [step, setStep] = useState<'trade' | 'details'>(mode === 'join' ? 'trade' : 'details'), [providerId, setProviderId] = useState(''), [more, setMore] = useState(mode === 'edit');
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading'), [offers, setOffers] = useState<string[]>([]), [busy, setBusy] = useState(false), [saved, setSaved] = useState(false), [problem, setProblem] = useState(''), working = useRef(false);
  const update = (change: Partial<typeof EMPTY>) => { setSaved(false); setForm(value => ({ ...value, ...change })); };
  const load = useCallback(async () => {
    setState('loading');
    if (mode === 'join') { try { const kept = JSON.parse(await AsyncStorage.getItem(DRAFT) || 'null'); if (kept?.trade) { setForm({ ...EMPTY, ...kept }); setStep('details'); } } catch { /* Start fresh. */ } }
    if (!user) { setState(mode === 'join' ? 'ready' : 'failed'); return; }
    const { data, error } = await supabase.from('pro_providers').select('*').eq('user_id', user.id).limit(1).maybeSingle();
    if (error) { console.warn('[pro business]', error); setState(mode === 'join' ? 'ready' : 'failed'); return; }
    if (mode === 'join') { if (data) { navigation.replace('ProsManageProfile'); return; } setForm(value => ({ ...value, email: value.email || user.email || '', phone: value.phone || user.phone || '' })); setState('ready'); return; }
    if (!data) { navigation.replace('ProsRegistration'); return; }
    const { data: trade } = data.trade_category ? await supabase.from('service_categories').select('id, name').eq('slug', data.trade_category).maybeSingle() : { data: null };
    setProviderId(data.id); setForm({ trade: data.trade_category || '', tradeName: trade?.name || data.trade_category || '', tradeId: trade?.id || '', business_name: data.business_name || '', phone: data.phone || '', email: data.email || '', description: data.description || '', years: data.years_in_business ? String(data.years_in_business) : '', license: data.license_number || '', insured: !!data.is_insured, radius: String(data.service_radius ?? 25), specialties: Array.isArray(data.specialties) ? data.specialties : [], area: null, areaText: data.location || [data.city, data.state].filter(Boolean).join(', ') });
    setState('ready');
  }, [user, mode, navigation]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [user?.id]);
  useEffect(() => { if (mode === 'join' && state === 'ready' && form.trade) void AsyncStorage.setItem(DRAFT, JSON.stringify(form)).catch(() => {}); }, [form, mode, state]);
  useEffect(() => {
    if (!form.tradeId) { setOffers([]); return; } let active = true;
    void supabase.from('service_category_questions').select('options').eq('category_id', form.tradeId).is('parent_question_id', null).limit(1).maybeSingle().then(({ data }) => { let list: any = data?.options; try { if (typeof list === 'string') list = JSON.parse(list); } catch { list = []; } if (active) setOffers(Array.isArray(list) ? list : []); });
    return () => { active = false; };
  }, [form.tradeId]);
  const pickTrade = (service: Service) => { update({ trade: service.slug || '', tradeName: service.name, tradeId: service.id, ...(service.slug === form.trade ? {} : { specialties: [] }) }); setStep('details'); };
  const save = async () => {
    if (working.current) return;
    if (!user) { navigation.navigate('Login', { returnTo: 'ProsRegistration' }); return; }
    working.current = true; setBusy(true); setProblem('');
    const area = form.area, record = { business_name: form.business_name.trim(), trade_category: form.trade || null, phone: form.phone.trim(), email: form.email.trim(), description: form.description.trim(), years_in_business: Number.parseInt(form.years, 10) || null, license_number: form.license.trim() || null, is_insured: form.insured, service_radius: Math.min(500, Math.max(1, Number.parseInt(form.radius, 10) || 25)), specialties: form.specialties, location: form.areaText.trim(), ...(area ? { city: area.city, state: area.state, zip_code: area.zip || null } : {}) };
    let error: any = null;
    try { ({ error } = mode === 'join' ? await supabase.from('pro_providers').insert({ ...record, user_id: user.id, provider_type: 'pro', is_active: true }) : await supabase.from('pro_providers').update({ ...record, updated_at: new Date().toISOString() }).eq('id', providerId).select('id').single()); } catch (failure) { error = failure; }
    working.current = false; setBusy(false);
    if (error) { console.warn('[pro business save]', error); setProblem('Your business was not saved. Everything you wrote is still here.'); return; }
    if (mode === 'join') { await AsyncStorage.removeItem(DRAFT).catch(() => {}); /* Apple subscriptions go through StoreKit, which needs the business to exist first. */ navigation.replace(Platform.OS === 'ios' && IAP_ENABLED ? 'ProsPaywall' : 'ProsDashboard'); } else setSaved(true);
  };
  const back = () => { if (step === 'trade' && mode === 'edit') setStep('details'); else if (step === 'details' && mode === 'join') setStep('trade'); else navigation.goBack(); };
  const complete = !!form.business_name.trim() && !!form.phone.trim() && /^\S+@\S+\.\S+$/.test(form.email.trim()) && !!form.areaText.trim() && (mode === 'edit' || (!!form.trade && !!form.area));
  return <StepScreen step={step === 'trade' ? 1 : 2} of={mode === 'join' ? 2 : 0} onBack={back} onClose={mode === 'join' ? () => navigation.goBack() : undefined} scrollKey={step}>
    {state === 'loading' && <ActivityIndicator color={c.accent} style={{ marginTop: 60 }} />}
    {state === 'failed' && <><Note>{copy('Your business could not load.')}</Note><Quiet text={copy('Try again')} onPress={() => void load()} /></>}
    {state === 'ready' && step === 'trade' && <><Title>{copy('What do you do?')}</Title><ServicePicker value={form.tradeId} onPick={pickTrade} /></>}
    {state === 'ready' && step === 'details' && <><Title>{copy('Your business')}</Title>
      <Row text={form.tradeName ? word(form.tradeName) : copy('What do you do?')} onPress={() => setStep('trade')} />
      <Field label={copy('Business name')} autoComplete="organization" maxLength={120} value={form.business_name} onChangeText={business_name => update({ business_name })} style={{ marginTop: 0 }} />
      <Field label={copy('Phone')} keyboardType="phone-pad" autoComplete="tel" maxLength={40} value={form.phone} onChangeText={phone => update({ phone })} />
      <Field label={copy('Email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" maxLength={200} value={form.email} onChangeText={email => update({ email })} />
      <AreaField label={copy('Where you work')} text={form.areaText} area={form.area} onChange={(areaText, area) => update({ areaText, area })} />
      {!!offers.length && <><Heading>{copy('What you offer')}</Heading><Chips>{offers.map(item => { const on = form.specialties.includes(item); return <Chip key={item} text={word(item)} on={on} onPress={() => update({ specialties: on ? form.specialties.filter(x => x !== item) : [...form.specialties, item] })} />; })}</Chips></>}
      {!more ? <Quiet text={copy('More details (optional)')} onPress={() => setMore(true)} /> : <><Heading>{copy('More details (optional)')}</Heading>
        <Field label={copy('About your business')} multiline maxLength={2000} value={form.description} onChangeText={description => update({ description })} />
        <Field label={copy('Miles you travel')} keyboardType="number-pad" maxLength={3} value={form.radius} onChangeText={radius => update({ radius })} />
        <Field label={copy('Years in business')} keyboardType="number-pad" maxLength={3} value={form.years} onChangeText={years => update({ years })} />
        <Field label={copy('License number')} maxLength={80} value={form.license} onChangeText={license => update({ license })} />
        <Toggle title={copy('I am insured')} on={form.insured} onChange={insured => update({ insured })} /></>}
      {!!problem && <Note>{copy(problem)}</Note>}
      <Main text={copy(busy ? 'Saving…' : mode === 'join' ? (user ? 'Join Tavvy Pros' : 'Sign in and join') : saved ? 'Saved' : 'Save')} disabled={busy || !complete} onPress={() => void save()} /></>}
  </StepScreen>;
}
