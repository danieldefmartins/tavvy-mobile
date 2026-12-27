/** What people say about the ship as a whole, and the form to add your own trip. Same as the website. */
import React, { useEffect, useRef, useState } from 'react';
import { DeviceEventEmitter, Modal, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import ContentSafetyActions, { CONTENT_SAFETY_CHANGED } from '../ContentSafetyActions';
import PlaceReviewGrid from '../PlaceReviewGrid';
import ReviewChoices from '../ReviewChoices';
import { Chip, Chips, Field, Heading, Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from '../steps/StepScreen';
import { useAuth } from '../../contexts/AuthContext';
import { useReviewWord } from '../../hooks/useCatalogCopy';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { CruiseShip } from '../../lib/cruises/catalog';
import { CruiseReview, CruiseSignal, fetchCruiseEvidence, fetchCruiseReviews, fetchCruiseSignals, saveCruiseVisit } from '../../lib/cruises/reviews';
import { PlaceEvidence } from '../../lib/placeEvidence';
import { buildPlaceReviewSummary } from '../../lib/placeReviewSummary';
import { cruiseDay } from './words';

const GROUPS = [['best_for', 'Good', 'good'], ['vibe', 'Feels like', 'vibe'], ['heads_up', 'Know before you go', 'headsup']] as const;
/** The server's own wording is not for people, so only these messages are shown as they are. */
const KNOWN = ['Choose a valid sailing date that is not in the future.', 'Sign in to share your experience.'];
export default function CruiseReviewPanel({ ship }: { ship: CruiseShip }) {
  const navigation = useNavigation<any>(), { user } = useAuth(), copy = useReleaseCopy(), said = useReviewWord(), c = useStepColors(), locale = useTranslation().i18n.language;
  const [evidence, setEvidence] = useState<PlaceEvidence | null>(null), [reviews, setReviews] = useState<CruiseReview[]>([]), [total, setTotal] = useState(0), [error, setError] = useState(false), [loading, setLoading] = useState(true), [refresh, setRefresh] = useState(0);
  const [topic, setTopic] = useState<string | null>(null), [loadingMore, setLoadingMore] = useState(false), [moreFailed, setMoreFailed] = useState(false);
  const generation = useRef(0), pagination = useRef<number | null>(null), formGeneration = useRef(0), saveLock = useRef(false);
  const [open, setOpen] = useState(false), [signals, setSignals] = useState<CruiseSignal[]>([]), [signalsFailed, setSignalsFailed] = useState(false), [selected, setSelected] = useState<Record<string, number>>({}), [date, setDate] = useState(''), [cabin, setCabin] = useState(''), [note, setNote] = useState(''), [saving, setSaving] = useState(false), [formError, setFormError] = useState(''), [message, setMessage] = useState('');
  useEffect(() => {
    let active = true; const request = ++generation.current, live = () => active && request === generation.current;
    pagination.current = null; setLoadingMore(false); setMoreFailed(false); setLoading(true); setError(false); setReviews([]); setTotal(0);
    void Promise.all([fetchCruiseEvidence(ship.universe_id), fetchCruiseReviews(ship.universe_id)]).then(([next, feed]) => { if (live()) { setEvidence(next); setReviews(feed.reviews); setTotal(feed.total); } }).catch(() => { if (live()) setError(true); }).finally(() => { if (live()) setLoading(false); });
    return () => { active = false; if (generation.current === request) generation.current++; };
  }, [ship.universe_id, refresh, user?.id]);
  useEffect(() => { const listener = DeviceEventEmitter.addListener(CONTENT_SAFETY_CHANGED, () => { generation.current++; setReviews([]); setTotal(0); setLoading(true); setRefresh(value => value + 1); }); return () => listener.remove(); }, []);
  const loadMore = async () => {
    const request = generation.current; if (pagination.current === request) return;
    pagination.current = request; setLoadingMore(true); setMoreFailed(false);
    try { const more = await fetchCruiseReviews(ship.universe_id, reviews.length); if (generation.current !== request) return; setReviews(current => [...current, ...more.reviews]); setTotal(more.total); }
    catch { if (generation.current === request) setMoreFailed(true); }
    finally { if (generation.current === request) { pagination.current = null; setLoadingMore(false); } }
  };
  useEffect(() => { formGeneration.current++; saveLock.current = false; setOpen(false); setSignals([]); setSignalsFailed(false); setSelected({}); setDate(''); setCabin(''); setNote(''); setSaving(false); setFormError(''); setMessage(''); setTopic(null); return () => { formGeneration.current++; }; }, [ship.universe_id, user?.id]);
  const start = async () => {
    if (!user) { navigation.navigate('Login'); return; }
    const request = formGeneration.current; setOpen(true); setFormError(''); setMessage(''); setSignalsFailed(false);
    try { const catalog = await fetchCruiseSignals(); if (request === formGeneration.current) setSignals(catalog); } catch { if (request === formGeneration.current) setSignalsFailed(true); }
  };
  const save = async () => {
    if (saveLock.current) return; saveLock.current = true;
    const request = formGeneration.current; setSaving(true); setFormError('');
    try {
      await saveCruiseVisit({ universeId: ship.universe_id, sailingDate: date.trim(), signals: Object.entries(selected).map(([signalId, intensity]) => ({ signalId, intensity })), publicNote: note, cabinCategoryId: cabin || null });
      if (request !== formGeneration.current) return;
      setSelected({}); setNote(''); setDate(''); setCabin(''); setMessage('Thank you for sharing your experience.'); setOpen(false); setRefresh(value => value + 1);
    } catch (e) { const text = (e as Error).message; if (request === formGeneration.current) setFormError(KNOWN.includes(text) ? text : 'Your review was not saved. Please try again.'); }
    finally { if (request === formGeneration.current) { saveLock.current = false; setSaving(false); } }
  };
  const sailing = ship.operating_status === 'operating', failed = error || evidence?.dataStatus === 'unavailable', close = () => { if (!saving) setOpen(false); };
  const shown = reviews.filter(review => !topic || review.signals?.some(signal => signal.label === topic));
  return <View><Heading>{copy('What people say')}</Heading>{!!message && <Note>{copy(message)}</Note>}
    {loading ? <Hint>{copy('Loading…')}</Hint>
      : failed ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => setRefresh(value => value + 1)} /></>
      : <>{evidence?.dataStatus === 'ready' && <View style={{ backgroundColor: c.panel, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 12 }}><PlaceReviewGrid mode="full" summary={buildPlaceReviewSummary(evidence, 'cruise_ship')} selectedTopic={topic} onSelect={(_section, next) => setTopic(next.label)} /></View>}
        {!!topic && <View style={{ marginTop: 12 }}><Chips><Chip text={`${said(topic)} ×`} on onPress={() => setTopic(null)} /></Chips></View>}
        {!!total && <Hint>{copy('Each review is about one trip. Your trip may be different.')}</Hint>}
        {shown.map(review => <View key={review.id} style={{ backgroundColor: c.panel, borderRadius: 20, padding: 18, marginTop: 12, gap: 10 }}><View><Text style={{ color: c.text, fontSize: 16, lineHeight: 22, fontWeight: '700' }}>{copy('Sailed on {{date}}').replace('{{date}}', () => cruiseDay(review.sailing_date, locale))}</Text>{!!review.cabin_category_name && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21 }}>{review.cabin_category_name}</Text>}</View>{!!review.public_note && <Text style={{ color: c.text, fontSize: 17, lineHeight: 25 }}>{review.public_note}</Text>}
          {GROUPS.map(([group, title, other]) => { const words = (review.signals || []).filter(signal => signal.category === group || signal.category === other).map(signal => said(signal.label) + (signal.intensity > 1 ? ` ×${signal.intensity}` : '')); return !!words.length && <View key={group}><Text style={{ color: c.muted, fontSize: 15, lineHeight: 20, fontWeight: '600' }}>{copy(title)}</Text><Text style={{ color: c.text, fontSize: 16, lineHeight: 23 }}>{words.join(', ')}</Text></View>; })}
          <ContentSafetyActions kind="cruise_visit" contentId={review.id} compact /></View>)}
        {!shown.length && (topic ? reviews.length < total && <Note>{copy('Nobody said that in the reviews shown here. Show more to look further.')}</Note> : <Note>{copy(sailing ? 'No reviews yet. Yours can be the first.' : 'You can review this ship once it is sailing.')}</Note>)}
        {moreFailed && <Note>{copy('We could not load this. Check your internet and try again.')}</Note>}
        {reviews.length < total && <Quiet text={copy(loadingMore ? 'Loading…' : 'Show more')} onPress={() => void loadMore()} />}</>}
    {sailing && !loading && <Main text={copy('Tell people how it was')} onPress={() => void start()} />}
    <Modal visible={open} animationType="slide" onRequestClose={close}><StepScreen step={0} of={0} onClose={close}>
      <Title>{copy('How was your cruise?')}</Title><View style={{ marginTop: -18, marginBottom: 20 }}><Hint>{copy('This is about the whole ship. For one restaurant or shop, use its own page.')}</Hint></View>
      <Field label={copy('What day did your cruise start?')} placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} maxLength={10} keyboardType="numbers-and-punctuation" editable={!saving} />
      {ship.cabin_categories.length > 0 && <View style={{ marginBottom: 16 }}><Text style={{ color: c.text, fontSize: 15, fontWeight: '600', marginBottom: 9 }}>{copy('What kind of cabin did you have? (optional)')}</Text><Chips>{[{ id: '', name: copy('I would rather not say') }, ...ship.cabin_categories].map(item => <Chip key={item.id} text={item.name} on={cabin === item.id} onPress={() => setCabin(item.id)} />)}</Chips></View>}
      {signalsFailed ? <><Note>{copy('Review words are unavailable. Please try again.')}</Note><Quiet text={copy('Try again')} onPress={() => void start()} /></> : !signals.length ? <Hint>{copy('Loading…')}</Hint> : <ReviewChoices signals={signals} subject="cruise_ship" selected={selected} onChange={setSelected} disabled={saving} maxSelections={30} />}
      <View style={{ marginTop: 18 }}><Field label={copy('Say something (optional)')} multiline maxLength={4000} value={note} onChangeText={setNote} editable={!saving} /></View>
      <Hint>{copy('Everyone can read this. Leave out your cabin number and where you are now. If you already reviewed this trip, saving changes that review.')}</Hint>
      {!!formError && <Note>{copy(formError)}</Note>}
      <Main text={copy(saving ? 'Saving…' : 'Save')} disabled={saving || !date || !Object.keys(selected).length} onPress={() => void save()} /><Quiet text={copy('Cancel')} onPress={close} />
    </StepScreen></Modal></View>;
}
