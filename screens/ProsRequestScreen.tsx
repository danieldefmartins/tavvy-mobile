/** Ask local pros for help: what, a couple of taps, where, how to reach you. One thing per screen. */
import React, { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import AreaField from '../components/pros/AreaField';
import ServicePicker, { Service } from '../components/pros/ServicePicker';
import { Done, Field, Heading, Main, Note, Quiet, Row, StepScreen, Title, Toggle } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useCatalogCopy } from '../hooks/useCatalogCopy';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { FoundAddress } from '../lib/geoSearch';
import { supabase } from '../lib/supabaseClient';

type Question = { id: string; question_text: string; question_type: 'single_choice' | 'multiple_choice' | 'text' | 'number'; options: string[]; is_required: boolean; parent_question_id: string | null };
type Step = 'service' | 'questions' | 'about' | 'contact' | 'done';
const DRAFT = 'tavvy:project-draft';
const EMPTY = { service: null as Service | null, answers: {} as Record<string, string | string[]>, description: '', area: null as FoundAddress | null, areaText: '', name: '', email: '', phone: '', share: false };

export default function ProsRequestScreen({ navigation, route }: any) {
  const copy = useReleaseCopy(), word = useCatalogCopy(), { user } = useAuth();
  const [step, setStep] = useState<Step>('service'), [form, setForm] = useState(EMPTY), [index, setIndex] = useState(0), [questions, setQuestions] = useState<Question[]>([]), [listed, setListed] = useState(false);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), [ready, setReady] = useState(false), sending = useRef(false), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const update = (change: Partial<typeof EMPTY>) => setForm(value => ({ ...value, ...change }));

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(DRAFT).then(raw => { const saved = raw && JSON.parse(raw); if (active && saved?.form) setForm({ ...EMPTY, ...saved.form }); }).catch(() => {}).finally(() => { if (active) setReady(true); });
    return () => { active = false; if (timer.current) clearTimeout(timer.current); };
  }, []);
  useEffect(() => { if (!ready) return; void (step === 'done' ? AsyncStorage.removeItem(DRAFT) : AsyncStorage.setItem(DRAFT, JSON.stringify({ form }))).catch(() => {}); }, [form, step, ready]);
  useEffect(() => {
    if (!user || !ready) return; const known = (user.user_metadata || {}) as Record<string, unknown>, text = (value: unknown) => typeof value === 'string' ? value : '';
    setForm(value => ({ ...value, name: value.name || text(known.full_name) || text(known.display_name), email: value.email || user.email || '', phone: value.phone || user.phone || '' }));
  }, [user, ready]);

  const shown = (answers: typeof EMPTY.answers) => questions.filter(q => !q.parent_question_id || answers[q.parent_question_id]?.length);
  const visible = shown(form.answers), question = visible[index], answer = question ? form.answers[question.id] : undefined;
  const go = (next: Step) => { setProblem(''); setStep(next); };
  const choose = async (service: Service) => {
    setForm(value => ({ ...value, service, answers: value.service?.id === service.id ? value.answers : {} })); setIndex(0);
    if (service.id === 'other') { setQuestions([]); go('about'); return; }
    const { data } = await supabase.from('service_category_questions').select('id, question_text, question_type, options, is_required, parent_question_id').eq('category_id', service.id).order('order', { ascending: true });
    // Questions only help pros answer better, so a failed load never blocks the request.
    const list = (data || []).map((q: any) => { let options = q.options; try { if (typeof options === 'string') options = JSON.parse(options); } catch { options = []; } return { ...q, options: Array.isArray(options) ? options : [] }; }) as Question[];
    list.sort((a, b) => Number(!!a.parent_question_id) - Number(!!b.parent_question_id)); setQuestions(list); go(list.length ? 'questions' : 'about');
  };
  const asked = useRef(false), { categoryId, categoryName, service: slug } = route?.params || {};
  // Opened from a service: that service is already chosen.
  useEffect(() => {
    if (!ready || asked.current) return; const byId = /^[0-9a-f-]{36}$/i.test(String(categoryId || '')); if (!byId && !slug) return; asked.current = true;
    if (byId) void choose({ id: categoryId, name: categoryName || '', parent_id: null });
    else void supabase.from('service_categories').select('id, name, slug, parent_id').eq('slug', slug).eq('is_active', true).limit(1).then(({ data }) => { if (data?.[0]) void choose(data[0] as Service); });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, categoryId, slug]);
  const nextQuestion = (answers = form.answers) => { if (index < shown(answers).length - 1) setIndex(index + 1); else go('about'); };
  const pick = (option: string) => {
    if (!question) return;
    if (question.question_type === 'multiple_choice') { const now = Array.isArray(answer) ? answer : []; update({ answers: { ...form.answers, [question.id]: now.includes(option) ? now.filter(x => x !== option) : [...now, option] } }); return; }
    const answers = { ...form.answers, [question.id]: option }; update({ answers }); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => nextQuestion(answers), 180);
  };
  const back = () => {
    if (busy) return;
    if (step === 'service') navigation.goBack();
    else if (step === 'questions') { if (index) setIndex(index - 1); else go('service'); }
    else if (step === 'about') { if (visible.length) { setIndex(visible.length - 1); go('questions'); } else go('service'); }
    else go('about');
  };
  const send = async () => {
    if (sending.current) return;
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) { setProblem('Enter a valid email so pros can answer you.'); return; }
    sending.current = true; setBusy(true); setProblem('');
    try {
      const { error } = await supabase.from('project_requests').insert({
        user_id: user?.id || null, category_id: form.service && form.service.id !== 'other' ? form.service.id : null, zip_code: form.area?.zip || '', city: form.area?.city || '', state: form.area?.state || '',
        description: form.description.trim(), dynamic_answers: form.answers, photos: [], status: 'pending', customer_name: form.name.trim(), customer_email: form.email.trim(), customer_phone: form.phone.trim(),
        privacy_preference: form.share ? 'share' : 'app_only', is_anonymous_submission: !user, contact_info_approved: false,
      });
      if (error) throw error; go('done');
    } catch (failure) { console.warn('[project request]', failure); setProblem('Your request could not be sent. Everything you wrote is still here.'); }
    finally { sending.current = false; setBusy(false); }
  };
  const browse = () => navigation.replace('ProsBrowse', {}), number = { service: 1, questions: 2, about: 3, contact: 4, done: 0 }[step], service = form.service?.id === 'other' ? '' : word(form.service?.name || '');

  if (step === 'done') return <StepScreen step={0} of={0}><Done title={copy('Request sent')} detail={copy('Your request is saved. You can also contact a pro directly right now.')} button={copy('Browse pros')} onPress={browse} /></StepScreen>;
  return <StepScreen step={number} of={4} onBack={back} onClose={() => navigation.goBack()} scrollKey={step + index}>
    {step === 'service' && <><Title>{copy('What do you need help with?')}</Title><ServicePicker value={form.service?.id} onPick={item => void choose(item)} onReady={() => setListed(true)} />{listed && <><Heading>{' '}</Heading><Row text={copy('Something else')} onPress={() => void choose({ id: 'other', name: 'Other', parent_id: null })} /></>}</>}
    {step === 'questions' && question && <><Title kicker={service}>{word(question.question_text)}</Title>
      {question.options.length ? question.options.map(option => <Row key={option} role={question.question_type === 'multiple_choice' ? 'checkbox' : 'radio'} text={word(option)} on={Array.isArray(answer) ? answer.includes(option) : answer === option} onPress={() => pick(option)} />)
        : <Field accessibilityLabel={word(question.question_text)} keyboardType={question.question_type === 'number' ? 'number-pad' : 'default'} value={typeof answer === 'string' ? answer : ''} onChangeText={value => update({ answers: { ...form.answers, [question.id]: value } })} />}
      {answer?.length ? <Main text={copy('Continue')} onPress={() => nextQuestion()} /> : (question.question_type !== 'single_choice' || !question.options.length || !question.is_required) && <Quiet text={copy('Skip')} onPress={() => nextQuestion()} />}</>}
    {step === 'about' && <><Title kicker={service}>{copy('Tell pros about it')}</Title>
      <Field multiline maxLength={2000} accessibilityLabel={copy('Tell pros about it')} placeholder={copy('What should be done? Size, age or timing helps.')} value={form.description} onChangeText={description => update({ description })} />
      <AreaField label={copy('Where is it?')} text={form.areaText} area={form.area} onChange={(areaText, area) => update({ areaText, area })} />
      <Main text={copy('Continue')} disabled={form.description.trim().length < 5 || !form.area} onPress={() => go('contact')} /></>}
    {step === 'contact' && <><Title>{copy('How can pros reach you?')}</Title>
      <Field label={copy('Your name')} autoComplete="name" textContentType="name" maxLength={120} value={form.name} onChangeText={name => update({ name })} />
      <Field label={copy('Email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" value={form.email} onChangeText={email => update({ email })} />
      <Field label={copy('Phone (optional)')} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" value={form.phone} onChangeText={phone => update({ phone })} />
      <Toggle title={copy('Let pros call or text me')} detail={form.share ? undefined : copy('Off: your phone and email stay private until you choose a pro.')} on={form.share} onChange={share => update({ share })} />
      {!!problem && <Note>{copy(problem)}</Note>}<Main text={copy(busy ? 'Sending…' : 'Send my request')} disabled={busy || !form.name.trim() || !form.email.trim()} onPress={() => void send()} /></>}
  </StepScreen>;
}
