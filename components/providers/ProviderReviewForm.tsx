/** Review a pro: what mattered most, how it went, a sentence. The rest is optional and out of the way. Same as the website. */
import React, { useRef, useState } from 'react';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Chip, Chips, Field, Heading, Hint, Main, Note, Quiet } from '../steps/StepScreen';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { PROVIDER_TAPS, ProviderTapDimension, ProviderTapKind } from '../../lib/providerReviewTaps';
import { supabase } from '../../lib/supabaseClient';

const OVERALL = ['Very poor', 'Poor', 'Mixed', 'Good', 'Excellent'], ENOUGH = 20;
export default function ProviderReviewForm({ providerId, kind, signedIn, onSaved }: { providerId: string; kind: ProviderTapKind; signedIn: boolean; onSaved: () => void }) {
  const copy = useReleaseCopy(), navigation = useNavigation<any>(), route = useRoute<any>(), working = useRef(false), [open, setOpen] = useState(false), [more, setMore] = useState(false), [taps, setTaps] = useState<Partial<Record<ProviderTapDimension, string>>>({}), [overall, setOverall] = useState(0), [content, setContent] = useState('');
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), [saved, setSaved] = useState(false), written = content.trim().length, ready = !!taps.main && !!overall && written >= ENOUGH;
  const chips = (part: ProviderTapDimension, title: string) => <><Heading>{copy(title)}</Heading><Chips>{PROVIDER_TAPS[kind][part].map(option => <Chip key={option.code} text={copy(option.label)} on={taps[part] === option.code} onPress={() => setTaps(value => ({ ...value, [part]: value[part] === option.code ? undefined : option.code }))} />)}</Chips></>;
  const submit = async () => {
    if (working.current || !ready) return;
    working.current = true; setBusy(true); setProblem('');
    try {
      const { data, error } = await supabase.rpc('submit_pro_provider_review_v1', { p_provider_id: providerId, p_rating: overall, p_title: '', p_content: content.trim(), p_main_tap: taps.main, p_good_tap: taps.good || null, p_vibe_tap: taps.vibe || null, p_heads_up_tap: taps.heads_up || null });
      if (error || typeof data !== 'string') throw error || new Error('not confirmed');
      setSaved(true); setOpen(false); onSaved();
    } catch (failure) { console.warn('[pro review]', failure); setProblem('Your review could not be saved. Please try again.'); }
    finally { working.current = false; setBusy(false); }
  };
  if (saved) return <Note>{copy('Thank you. Your review is saved.')}</Note>;
  if (!open) return <Main text={copy(signedIn ? 'Write a review' : 'Sign in to write a review')} onPress={() => signedIn ? setOpen(true) : navigation.navigate('Login', { returnTo: route.name, returnParams: route.params })} />;
  return <>
    {chips('main', 'What mattered most?')}
    <Heading>{copy('How did it go?')}</Heading><Chips>{OVERALL.map((label, index) => <Chip key={label} text={copy(label)} on={overall === index + 1} onPress={() => setOverall(index + 1)} />)}</Chips>
    <Heading>{copy('What happened?')}</Heading><Field accessibilityLabel={copy('What happened?')} multiline maxLength={4000} value={content} placeholder={copy('What they did for you and how it turned out')} onChangeText={setContent} />{written > 0 && written < ENOUGH && <Hint>{copy('A few more words, please.')}</Hint>}
    {more ? <>{chips('good', 'What was good?')}{chips('vibe', 'What were they like?')}{chips('heads_up', 'Anything to know before hiring?')}</> : <Quiet text={copy('Add more (optional)')} onPress={() => setMore(true)} />}
    {!!problem && <Note>{copy(problem)}</Note>}
    <Main text={copy(busy ? 'Saving…' : 'Post review')} disabled={!ready || busy} onPress={() => void submit()} /><Quiet text={copy('Cancel')} onPress={() => { if (!busy) setOpen(false); }} />
  </>;
}
