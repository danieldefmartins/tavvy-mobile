/** What is on near a place: your location if you share it, or any town you type. Same as the website. */
import React, { useEffect, useRef, useState } from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { Chip, Chips, Field, Hint, Main, Note, Quiet, Row, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { eventPrice } from '../lib/eventDiscovery';
import { getHappeningNowEvents, TavvyEvent } from '../lib/eventsService';
import { FoundAddress, searchArea } from '../lib/geoSearch';

type Area = { lat: number; lng: number; name: string };
type When = 'tonight' | 'weekend' | 'week' | 'all';
/** A phone indoors can look for its position forever; after this the person types a town. */
const GPS_PATIENCE = 10000;
const AREA = '@tavvy_events_area', TIMES: [When, string][] = [['tonight', 'Tonight'], ['weekend', 'This Weekend'], ['week', 'This Week'], ['all', 'This month']];
const KINDS: [string, string][] = [['concerts', 'Concerts'], ['sports', 'Sports'], ['festivals', 'Festivals'], ['arts', 'Arts']];
export default function HappeningNowScreen() {
  const copy = useReleaseCopy(), c = useStepColors(), navigation = useNavigation<any>(), locale = useTranslation().i18n.language || 'en';
  const [area, setArea] = useState<Area | null>(null), [asking, setAsking] = useState(false), [ready, setReady] = useState(false), [text, setText] = useState(''), [towns, setTowns] = useState<FoundAddress[]>([]), [refused, setRefused] = useState(false), [locating, setLocating] = useState(false);
  const [time, setTime] = useState<When>('week'), [kind, setKind] = useState(''), [events, setEvents] = useState<TavvyEvent[]>([]), [loading, setLoading] = useState(false), [failed, setFailed] = useState(false), [retry, setRetry] = useState(0);
  // A town picked while the phone is still looking wins: a late position is thrown away.
  const search = useRef(0);
  const choose = (next: Area) => { ++search.current; setKind(''); setLocating(false); setArea(next); setAsking(false); setText(''); setTowns([]); setRefused(false); void AsyncStorage.setItem(AREA, JSON.stringify(next)).catch(() => {}); };
  const here = async () => {
    const mine = ++search.current; let timer: ReturnType<typeof setTimeout> | undefined;
    const find = async () => await Location.getLastKnownPositionAsync({ maxAge: 30 * 60000 }).catch(() => null) || await Location.getCurrentPositionAsync({ mayShowUserSettingsDialog: false });
    const { coords } = await Promise.race([find(), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('GPS_SLOW')), GPS_PATIENCE); })]).finally(() => clearTimeout(timer));
    if (mine === search.current) choose({ lat: coords.latitude, lng: coords.longitude, name: '' });
  };
  const locate = async () => { setLocating(true); try { if ((await Location.requestForegroundPermissionsAsync()).status !== 'granted') setRefused(true); else await here(); } catch { setRefused(true); } finally { setLocating(false); } };
  useEffect(() => { (async () => {
    const saved = await AsyncStorage.getItem(AREA).then(raw => raw && JSON.parse(raw)).catch(() => null);
    if (Number.isFinite(saved?.lat) && Number.isFinite(saved?.lng)) setArea(saved);
    // Already allowed before? Then there is nothing to ask.
    else { setReady(true); if (await Location.getForegroundPermissionsAsync().then(answer => answer.status === 'granted').catch(() => false)) { setLocating(true); await here().catch(() => {}); setLocating(false); } }
    setReady(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  })(); return () => { ++search.current; }; }, []);
  useEffect(() => {
    if (text.trim().length < 2) { setTowns([]); return; }
    const stop = new AbortController(), timer = setTimeout(() => { searchArea(text, stop.signal).then(setTowns).catch(() => { if (!stop.signal.aborted) setTowns([]); }); }, 300);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [text]);
  useEffect(() => {
    if (!area) return; let live = true; setLoading(true); setFailed(false);
    getHappeningNowEvents({ lat: area.lat, lng: area.lng, radiusMiles: 50, timeFilter: time }).then(rows => { if (live) setEvents(rows); }).catch(error => { console.warn('[events]', error); if (live) { setEvents([]); setFailed(true); } }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [area, time, retry]);
  const kinds = KINDS.filter(([id]) => events.some(event => event.category === id)), picked = kinds.length > 1 && kinds.some(([id]) => id === kind) ? kind : '', shown = events.filter(event => !picked || event.category === picked); // A filter without a visible button must not hide anything.
  const when = (value: string, noTime?: boolean) => { const day = new Date(value), now = new Date(), next = new Date(now); next.setDate(now.getDate() + 1); const hour = day.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }); return `${day.toDateString() === now.toDateString() ? copy('Today') : day.toDateString() === next.toDateString() ? copy('Tomorrow') : day.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric' })}${noTime ? '' : `, ${hour}`}`; };
  const add = () => navigation.navigate('Apps', { screen: 'UniversalAdd', params: { kind: 'event' } });
  if (!ready) return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}><Hint>{copy('Loading…')}</Hint></StepScreen>;
  if (!area || asking) return <StepScreen step={0} of={0} scrollKey="where" onBack={() => asking ? setAsking(false) : navigation.goBack()}><Title kicker={copy('Happening Now')}>{copy('Where should we look?')}</Title>
    <Field accessibilityLabel={copy('Town or ZIP code')} placeholder={copy('Town or ZIP code')} value={text} onChangeText={setText} autoCorrect={false} />
    {towns.map(town => <Row key={town.label} text={town.label} icon="location-outline" onPress={() => choose({ lat: town.latitude, lng: town.longitude, name: town.city || town.label })} />)}
    <Main text={copy(locating ? 'Loading…' : 'Use my location')} disabled={locating} onPress={() => void locate()} />{refused && <Note>{copy('Your phone is not sharing your location. Type a town instead.')}</Note>}</StepScreen>;
  return <StepScreen step={0} of={0} scrollKey="events" onBack={() => navigation.goBack()}><Title>{copy('Happening Now')}</Title>
    <Chips><TouchableOpacity accessibilityRole="button" onPress={() => setAsking(true)} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: c.tint }}><Ionicons name="location-outline" size={18} color={c.link} /><Text style={{ color: c.link, fontSize: 16, fontWeight: '600' }}>{area.name || copy('Near you')}</Text></TouchableOpacity></Chips>
    <View style={{ marginTop: 12 }}><Chips>{TIMES.map(([id, label]) => <Chip key={id} text={copy(label)} on={time === id} onPress={() => { setTime(id); setKind(''); }} />)}</Chips></View>
    {kinds.length > 1 && <View style={{ marginTop: 12 }}><Chips>{kinds.map(([id, label]) => <Chip key={id} text={copy(label)} on={picked === id} onPress={() => setKind(picked === id ? '' : id)} />)}</Chips></View>}
    <View style={{ height: 20 }} />
    {loading ? <Hint>{copy('Loading…')}</Hint> : failed ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Main text={copy('Try again')} onPress={() => setRetry(value => value + 1)} /></>
      : shown.length ? <>{shown.map(event => <TouchableOpacity key={event.id} accessibilityRole="button" onPress={() => navigation.navigate('EventDetail', { event })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.panel, borderRadius: 20, padding: 12, marginBottom: 10 }}>
          <View style={{ width: 84, height: 84, borderRadius: 14, overflow: 'hidden', backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}>{event.image_url ? <Image source={{ uri: event.image_url }} style={{ width: 84, height: 84 }} /> : <Ionicons name="calendar-outline" size={26} color={c.link} />}</View>
          <View style={{ flex: 1 }}><Text style={{ color: c.link, fontSize: 15, fontWeight: '600' }}>{when(event.start_time, event.no_time)}</Text><Text style={{ color: c.text, fontSize: 17, lineHeight: 22, fontWeight: '700', marginVertical: 2 }}>{event.title}</Text><Text style={{ color: c.muted, fontSize: 15 }}>{[event.venue_name || event.address || event.city, event.price_min != null && copy(eventPrice(event))].filter(Boolean).join(' · ')}</Text></View></TouchableOpacity>)}<Quiet text={copy('Add an event')} onPress={add} /></>
      : <><Title>{copy('Nothing listed here yet')}</Title><View style={{ marginTop: -18 }}><Hint>{copy('Know about a market, a show or a game? Add it so people nearby can find it.')}</Hint></View><Main text={copy('Add an event')} onPress={add} />{time !== 'all' && <Quiet text={copy('Look at the whole month')} onPress={() => setTime('all')} />}</>}
  </StepScreen>;
}
