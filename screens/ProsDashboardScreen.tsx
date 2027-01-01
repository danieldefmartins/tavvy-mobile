/** A pro's home: customer requests first, then the few things a pro comes here to change. Same as the website. */
import { PAID_PLANS_VISIBLE } from '../lib/iapConfig';
import React, { useCallback, useState } from 'react';
import { Image, Linking, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { Chip, Chips, Field, Heading, Hint, Main, Note, Quiet, Row, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { supabase } from '../lib/supabaseClient';

const PROFILE = ['business_name', 'phone', 'email', 'location', 'description', 'trade_category', 'years_in_business'];
export default function ProsDashboardScreen() {
  const copy = useReleaseCopy(), c = useStepColors(), navigation = useNavigation<any>(), { user } = useAuth(), locale = useTranslation().i18n.language || 'en';
  const [provider, setProvider] = useState<any>(null), [leads, setLeads] = useState<any[]>([]), [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading'), [open, setOpen] = useState(''), [amount, setAmount] = useState(''), [detail, setDetail] = useState(''), [busy, setBusy] = useState(false), [problem, setProblem] = useState('');
  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase.from('pro_providers').select('*').eq('user_id', user.id).order('created_at').limit(1).maybeSingle();
    if (error) { console.warn('[pro]', error); setState('failed'); return; } setProvider(data);
    if (data) { const { data: rows, error: failure } = await supabase.from('pro_request_matches').select('*, project_request:project_requests(*)').eq('pro_id', data.id).order('created_at', { ascending: false }); if (failure) { console.warn('[pro requests]', failure); setState('failed'); return; } setLeads(rows || []); }
    setState('ready');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const show = (lead: any) => { setProblem(''); setOpen(open === lead.id ? '' : lead.id); setAmount(lead.quote_amount_cents ? String(lead.quote_amount_cents / 100) : ''); setDetail(lead.quote_description || ''); };
  const cents = Math.round(Number(amount.replace(',', '.')) * 100), good = Number.isSafeInteger(cents) && cents > 0 && cents <= 2147483647 && !!detail.trim();
  const quote = async (id: string) => {
    if (busy || !provider || !good) return; setBusy(true); setProblem(''); const now = new Date().toISOString();
    const change = { pro_status: 'quoted', quote_amount_cents: cents, quote_description: detail.trim(), pro_responded_at: now, updated_at: now, quote_valid_until: new Date(Date.now() + 7 * 86400000).toISOString() };
    const { error } = await supabase.from('pro_request_matches').update(change).eq('id', id).eq('pro_id', provider.id).select('id').single();
    setBusy(false); if (error) { console.warn('[pro quote]', error); setProblem('Your quote was not sent. Please try again.'); return; }
    setLeads(list => list.map(lead => lead.id === id ? { ...lead, ...change } : lead)); setOpen('');
  };
  const date = (value: string) => new Date(value).toLocaleDateString(locale, { month: 'short', day: 'numeric' }), money = (value: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', maximumFractionDigits: value % 100 ? 2 : 0 }).format(value / 100), back = () => navigation.goBack();
  if (!user) return <StepScreen step={0} of={0} onBack={back}><Title>{copy('Your business')}</Title><Main text={copy('Sign in')} onPress={() => navigation.navigate('Login', { returnTo: 'ProsDashboard' })} /></StepScreen>;
  if (state === 'loading' && !provider) return <StepScreen step={0} of={0} onBack={back}><Hint>{copy('Loading…')}</Hint></StepScreen>;
  if (!provider) return <StepScreen step={0} of={0} onBack={back}>{state === 'failed' ? <><Note>{copy('Your business could not load.')}</Note><Main text={copy('Try again')} onPress={() => { setState('loading'); void load(); }} /></> : <><Title>{copy('Add your business')}</Title><Text style={{ color: c.text, fontSize: 17, lineHeight: 25, marginTop: -8 }}>{copy('Customers can find you, see your work and write to you.')}</Text><Main text={copy('Continue')} onPress={() => navigation.navigate('ProsRegistration')} /></>}</StepScreen>;
  const missing = PROFILE.filter(key => !String(provider[key] ?? '').trim()).length, status = String(provider.subscription_status || ''), active = status === 'active' || status === 'trialing';
  const text = { color: c.text, fontSize: 16, lineHeight: 24 }, muted = { color: c.muted, fontSize: 15, lineHeight: 21 };
  return <StepScreen step={0} of={0} onBack={back}><Title>{provider.business_name || copy('Your business')}</Title>
    {missing > 0 && <Row text={`${copy('Finish your profile')} · ${PROFILE.length - missing} / ${PROFILE.length}`} onPress={() => navigation.navigate('ProsManageProfile')} />}
    <Heading>{copy('Customer requests')}</Heading>
    {state === 'failed' && <><Note>{copy('Requests could not load.')}</Note><Quiet text={copy('Try again')} onPress={() => void load()} /></>}
    {state === 'ready' && !leads.length && <View style={{ backgroundColor: c.panel, borderRadius: 18, padding: 18 }}><Text style={[text, { fontSize: 17, fontWeight: '700' }]}>{copy('No requests yet')}</Text><Text style={muted}>{copy('They will show up here. A complete profile helps customers choose you.')}</Text></View>}
    {leads.map(lead => { const job = lead.project_request || {}, on = open === lead.id, sent = lead.pro_status === 'quoted', answers = Object.entries(job.dynamic_answers || {}).filter(([question, answer]) => !/^[0-9a-f-]{36}$/i.test(question) && answer != null && String(answer));
      return <View key={lead.id} style={{ backgroundColor: c.panel, borderRadius: 18, padding: 16, marginBottom: 9 }}>
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => show(lead)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ flex: 1 }}><Text style={[text, { fontSize: 17, fontWeight: '700' }]}>{job.customer_name || copy('Customer')}</Text>{!on && !!job.description && <Text numberOfLines={2} style={text}>{job.description}</Text>}<Text style={muted}>{[[job.city, job.state].filter(Boolean).join(', '), lead.created_at && date(lead.created_at)].filter(Boolean).join(' · ')}</Text></View>{sent ? <Text style={{ color: c.link, fontSize: 15, fontWeight: '600', maxWidth: 110, textAlign: 'right' }}>{copy('Quote sent')}{lead.quote_amount_cents ? `\n${money(lead.quote_amount_cents)}` : ''}</Text> : <Ionicons name={on ? 'chevron-up' : 'chevron-forward'} size={18} color={c.muted} />}</TouchableOpacity>
        {on && <View style={{ marginTop: 12 }}>{!!job.description && <Text style={text}>{job.description}</Text>}
          {answers.map(([question, answer]) => <View key={question} style={{ marginTop: 10 }}><Text style={muted}>{question}</Text><Text style={text}>{Array.isArray(answer) ? answer.join(', ') : String(answer)}</Text></View>)}
          {!!job.photos?.length && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingTop: 14 }}>{job.photos.map((photo: string) => <Image key={photo} source={{ uri: photo }} style={{ width: 130, height: 130, borderRadius: 16 }} />)}</ScrollView>}
          <View style={{ height: 18 }} /><Field style={{ backgroundColor: c.soft }} label={copy('Your price in dollars')} keyboardType="decimal-pad" value={amount} onChangeText={setAmount} /><Field style={{ backgroundColor: c.soft }} label={copy('What is included?')} multiline maxLength={2000} value={detail} onChangeText={setDetail} />
          {!!problem && <Note>{copy(problem)}</Note>}<Main text={copy(busy ? 'Sending…' : 'Send a quote')} disabled={busy || !good} onPress={() => void quote(lead.id)} /><Quiet text={copy('Send a message')} onPress={() => navigation.navigate('ProsMessages', { leadId: job.id, customerName: job.customer_name })} /></View>}
      </View>; })}
    <Heading>{copy('Your business')}</Heading><Row text={copy('Edit your business')} onPress={() => navigation.navigate('ProsManageProfile')} /><Row text={copy('Messages')} onPress={() => navigation.navigate('ProsMessages', {})} /><Row text={copy('Get help')} onPress={() => void Linking.openURL('mailto:support@tavvy.com').catch(() => setProblem('Write to support@tavvy.com'))} />
    <Heading>{copy('Work hours')}</Heading><Chips><Chip text={copy('Time clock')} onPress={() => navigation.navigate('TimeClock')} /><Chip text={copy('My hours')} onPress={() => navigation.navigate('MyTimesheet')} /></Chips>
    {(PAID_PLANS_VISIBLE || active || status === 'past_due') && <Heading>{copy('Your plan')}</Heading>}{active || status === 'past_due' ? <View style={{ backgroundColor: c.panel, borderRadius: 18, padding: 18, flexDirection: 'row', justifyContent: 'space-between' }}><Text style={[text, { fontSize: 17 }]}>{copy(status === 'active' ? 'Active' : status === 'trialing' ? 'Trial' : 'Payment due')}</Text>{!!provider.subscription_expires_at && <Text style={muted}>{date(provider.subscription_expires_at)}</Text>}</View> : PAID_PLANS_VISIBLE && <Row text={copy('See the Pro plan')} onPress={() => navigation.navigate('ProsPaywall')} />}
  </StepScreen>;
}
