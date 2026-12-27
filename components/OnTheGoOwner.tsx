/** For food trucks and mobile services: go live, plan stops, fix the details. One thing per screen. Same as the website. */
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useCatalogCopy } from '../hooks/useCatalogCopy';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { FoundAddress } from '../lib/geoSearch';
import { safeBusinessUrl } from '../lib/onthego';
import { fetchMobileDetails, MOBILE_PROFILE_FIELDS, saveMobileBusinessProfile } from '../lib/onthegoDetails';
import { clockWords, stopWords } from '../lib/onthegoWords';
import { OWNER_CATEGORIES, useOnTheGoOwner } from '../lib/useOnTheGoOwner';
import { useOnTheGoSchedule } from '../lib/useOnTheGoSchedule';
import { LiveLine } from './OnTheGoStatus';
import AddressField from './steps/AddressField';
import { Chip, Chips, Field, Heading, Hint, Main, Note, Quiet, Row, StepScreen, Title, useStepColors } from './steps/StepScreen';
import WhenField from './steps/WhenField';

type View_ = '' | 'live' | 'length' | 'stop' | 'time' | 'edit' | 'new';
const FIRST = ['name', 'service_area', 'phone', 'website', 'description'];
const soon = (day: number, hour: number) => { const date = new Date(); date.setDate(date.getDate() + day); date.setHours(hour, 0, 0, 0); return date.toISOString(); };
export default function OnTheGoOwner({ onClose }: { onClose: () => void }) {
  const copy = useReleaseCopy(), word = useCatalogCopy(), c = useStepColors(), navigation = useNavigation<any>(), locale = useTranslation().i18n.language || 'en', owner = useOnTheGoOwner();
  const [view, setView] = useState<View_>(''), [spot, setSpot] = useState<FoundAddress | null>(null), [hours, setHours] = useState(4), [note, setNote] = useState(''), [ask, setAsk] = useState(''), [ending, setEnding] = useState(false), [problem, setProblem] = useState('');
  const [name, setName] = useState(''), [category, setCategory] = useState(''), [area, setArea] = useState(''), [step, setStep] = useState(1), [from, setFrom] = useState(soon(1, 11)), [to, setTo] = useState(soon(1, 15));
  const schedule = useOnTheGoSchedule(owner.placeId, owner.scheduleVersion), place = owner.places.find(item => item.id === owner.placeId), session = owner.session, live = !!session && owner.confirmed;
  useEffect(() => { setView(''); setSpot(null); setNote(''); setProblem(''); setEnding(false); setAsk(''); }, [owner.placeId, owner.signedIn]);
  const go = (next: View_) => { setProblem(''); setView(next); }, back = () => view === 'length' ? go('live') : view === 'time' ? go('stop') : view === 'new' && step > 1 ? setStep(step - 1) : view ? go('') : !place && step > 1 ? setStep(step - 1) : onClose();
  const said = problem || owner.message, trouble = !!said && <Note>{copy(said)}</Note>, lead = (text: string) => <Text style={{ color: c.text, fontSize: 17, lineHeight: 24, marginTop: -8, marginBottom: 18 }}>{text}</Text>;
  const where = (address: FoundAddress) => address.place && !address.label.startsWith(address.place) ? `${address.place}, ${address.label}` : address.label;
  const start = async () => { if (spot && await owner.goLive(spot.latitude, spot.longitude, where(spot), hours, note.trim())) go(''); };
  const move = (iso: string) => { const length = Math.max(3600000, Date.parse(to) - Date.parse(from)); setFrom(iso); setTo(new Date(Date.parse(iso) + length).toISOString()); };
  const addStop = async () => { if (!spot) return; if (Date.parse(from) <= Date.now() || Date.parse(to) <= Date.parse(from)) { setProblem(Date.parse(from) <= Date.now() ? 'Pick a time that has not passed yet.' : 'The end has to be after the start.'); return; } if (await owner.schedule(spot.place || spot.line1 || spot.city, spot.label, spot.latitude, spot.longitude, from, to)) go(''); };
  const register = async () => { if (await owner.register(name, category, area)) { setName(''); setCategory(''); setArea(''); setStep(1); go(''); } };
  const body = owner.busy && !owner.signedIn && !place ? <Hint>{copy('Loading…')}</Hint>
    : !owner.signedIn ? <><Title>{copy('Tell people where you are today')}</Title>{lead(copy('Food trucks, coffee carts, mobile groomers, mechanics: share your spot and people nearby will find you.'))}<Main text={copy('Sign in')} onPress={() => navigation.navigate('Login', { returnTo: 'OnTheGo' })} /></>
    : view === 'new' || !place ? step === 1 ? <><Title>{copy('What is your business called?')}</Title><Field accessibilityLabel={copy('Business name')} placeholder={copy('Business name')} maxLength={120} value={name} onChangeText={setName} /><Main text={copy('Continue')} disabled={!name.trim()} onPress={() => setStep(2)} /></>
      : step === 2 ? <><Title>{copy('What do you do?')}</Title>{OWNER_CATEGORIES.map(item => <Row key={item} text={word(item)} onPress={() => { setCategory(item); setStep(3); }} />)}</>
      : <><Title>{copy('Which area do you cover?')}</Title><Field accessibilityLabel={copy('Town or neighborhood')} placeholder={copy('Town or neighborhood')} maxLength={160} value={area} onChangeText={setArea} />{trouble}<Main text={copy(owner.busy ? 'Saving…' : 'Create my page')} disabled={!area.trim() || owner.busy} onPress={() => void register()} /></>
    : view === 'live' ? <><Title>{copy('Where are you?')}</Title><AddressField onPick={address => { setSpot(address); if (session) setNote(session.today_note || ''); go('length'); }} /></>
    : view === 'length' && spot ? <><Title>{copy(live ? 'Move your pin here?' : session ? 'Go live' : 'How long will you be here?')}</Title>{lead(where(spot))}{!session && <Chips>{[2, 4, 6, 8].map(value => <Chip key={value} text={copy('Until {{time}}').replace('{{time}}', clockWords(Date.now() + value * 3600000, locale))} on={hours === value} onPress={() => setHours(value)} />)}</Chips>}<View style={{ height: 18 }} /><Field label={copy('A note for today (optional)')} maxLength={280} placeholder={copy('Two tacos for five dollars until noon')} value={note} onChangeText={setNote} />{trouble}<Main text={copy(owner.busy ? 'Saving…' : live ? 'Move my pin' : 'Go live')} disabled={owner.busy} onPress={() => void start()} /><Hint center>{copy('Everyone can see this spot while you are live. You can stop at any time.')}</Hint></>
    : view === 'stop' ? <><Title>{copy('Where will you be?')}</Title><AddressField onPick={address => { setSpot(address); go('time'); }} /></>
    : view === 'time' && spot ? <><Title>{copy('When will you be there?')}</Title>{lead(where(spot))}<WhenField label={copy('From')} value={from} onChange={move} /><WhenField label={copy('To')} value={to} from={from} onChange={setTo} />{trouble}<Main text={copy(owner.busy ? 'Saving…' : 'Add this stop')} disabled={owner.busy} onPress={() => void addStop()} /></>
    : view === 'edit' ? <Details key={owner.placeId} placeId={owner.placeId} onSaved={() => { void owner.recover(); go(''); }} />
    : <><Title>{place.name}</Title>
      {live ? <><LiveLine text={copy('Live until {{time}}').replace('{{time}}', clockWords(session!.scheduled_end_at, locale))} /><Text style={{ color: c.text, fontSize: 17, lineHeight: 24, marginTop: 6 }}>{session!.session_address}{session!.today_note ? ` · ${session!.today_note}` : ''}</Text>
        {ending ? <><Note>{copy('Take your pin off the map now?')}</Note><View style={{ marginTop: 14 }}><Chips><Chip on text={copy('Stop now')} onPress={async () => { if (await owner.end()) setEnding(false); }} /><Chip text={copy('Keep going')} onPress={() => setEnding(false)} /></Chips></View></> : <><Main text={copy('I moved')} onPress={() => go('live')} /><Quiet text={copy('I am done for today')} onPress={() => setEnding(true)} /></>}</>
        : <View style={{ marginTop: -20 }}><Main text={copy(session ? 'Finish sharing your spot' : 'Go live now')} onPress={() => go('live')} /></View>}
      {trouble}
      <Heading>{copy('Coming stops')}</Heading>{!!schedule.error && <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => void schedule.refresh()} /></>}
      {schedule.stops.map(stop => <View key={stop.id} style={{ backgroundColor: c.panel, borderRadius: 18, paddingHorizontal: 18, paddingVertical: 14, marginBottom: 9 }}><Text style={{ color: c.text, fontSize: 17, lineHeight: 23, fontWeight: '700' }}>{stop.event_title || stop.location_name}</Text><Text style={{ color: c.muted, fontSize: 15, lineHeight: 21 }}>{stopWords(stop.scheduled_start, stop.scheduled_end, copy, locale)}</Text>
        {ask === stop.id ? <View style={{ marginTop: 10 }}><Chips><Chip on text={copy('Cancel this stop')} onPress={async () => { if (await schedule.cancel(stop.id)) setAsk(''); }} /><Chip text={copy('Keep it')} onPress={() => setAsk('')} /></Chips></View> : <View style={{ alignItems: 'flex-start' }}><Quiet text={copy('Cancel')} onPress={() => setAsk(stop.id)} /></View>}</View>)}
      <Row text={copy('Add a stop')} onPress={() => go('stop')} />{schedule.nextOffset !== null && <Quiet text={copy('Show more')} onPress={() => void schedule.loadMore()} />}
      <Heading>{copy('Your page')}</Heading><Row text={copy('See it like a customer')} onPress={async () => { const id = await owner.enableDetails(); if (id) navigation.navigate('PlaceDetails', { placeId: id, mobileBusinessId: owner.placeId }); }} /><Row text={copy('Edit the details')} onPress={() => go('edit')} />
      {owner.places.length > 1 && <><Heading>{copy('Your other businesses')}</Heading>{owner.places.filter(item => item.id !== owner.placeId).map(item => <Row key={item.id} text={item.name} onPress={() => owner.selectPlace(item.id)} />)}</>}
      <Quiet text={copy('Add another business')} onPress={() => { setStep(1); go('new'); }} /></>;
  return <StepScreen step={0} of={0} scrollKey={`${view}${step}${owner.placeId}`} onBack={back}>{body}</StepScreen>;
}
function Details({ placeId, onSaved }: { placeId: string; onSaved: () => void }) {
  const copy = useReleaseCopy(), [draft, setDraft] = useState<Record<string, string> | null>(null), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false), [retry, setRetry] = useState(0), [more, setMore] = useState(false);
  useEffect(() => { let active = true; setProblem(''); fetchMobileDetails({ tavvyPlaceId: placeId }).then(data => { if (!active) return; if (!data) throw new Error(); setDraft(Object.fromEntries(MOBILE_PROFILE_FIELDS.map(([key]) => [key, String((data.place as any)[key] || '')]))); }).catch(() => { if (active) setProblem('We could not load this. Check your internet and try again.'); }); return () => { active = false; }; }, [placeId, retry]);
  const save = async () => { if (!draft || busy) return; const values = { ...draft }; for (const key of ['website', 'instagram', 'facebook', 'twitter', 'tiktok']) if (values[key]?.trim()) { const url = safeBusinessUrl(values[key]); if (!url) { setProblem('That link does not look right. Check it and try again.'); return; } values[key] = url; } setBusy(true); setProblem(''); try { await saveMobileBusinessProfile(placeId, values); onSaved(); } catch { setProblem('That did not save. Check your internet and try again.'); } finally { setBusy(false); } };
  return <><Title>{copy('Edit the details')}</Title>{draft ? <>{MOBILE_PROFILE_FIELDS.filter(([key]) => more || FIRST.includes(key)).map(([key, label]) => <Field key={key} label={copy(label)} multiline={key === 'description' || key === 'hours_display'} autoCapitalize={/website|email|instagram|facebook|twitter|tiktok/.test(key) ? 'none' : undefined} keyboardType={key === 'phone' ? 'phone-pad' : key === 'email' ? 'email-address' : undefined} value={draft[key]} onChangeText={value => setDraft({ ...draft, [key]: value })} />)}{!more && <Quiet text={copy('More details')} onPress={() => setMore(true)} />}</> : !problem && <Hint>{copy('Loading…')}</Hint>}{!!problem && <Note>{copy(problem)}</Note>}{draft ? <Main text={copy(busy ? 'Saving…' : 'Save')} disabled={busy || !draft.name?.trim()} onPress={() => void save()} /> : !!problem && <Main text={copy('Try again')} onPress={() => setRetry(retry + 1)} />}</>;
}
