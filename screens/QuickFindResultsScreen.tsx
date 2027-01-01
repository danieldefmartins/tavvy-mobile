/** One quick list ("Restrooms", "Coffee & WiFi"): the closest places first, with the way to get there. */
import React, { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import * as Location from 'expo-location';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import PlaceRow from '../components/PlaceRow';
import { Field, Hint, Main, Note, Quiet, StepScreen, Title } from '../components/steps/StepScreen';
import { useCatalogCopy, useReviewWord } from '../hooks/useCatalogCopy';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { categoryName } from '../lib/categoryName';
import { openWords } from '../lib/hoursWords';
import { isCanonicalPlaceId } from '../lib/placeDetailsLookup';
import { openLineFrom, parseHours } from '../lib/placeHours';
import { searchAcrossProviders } from '../lib/placeSearch';
import { placeTimeZone } from '../lib/placeTimeZone';
import { distanceKm, SearchCoordinates, SearchPlace } from '../lib/searchIntent';
import { formatDistanceMeters } from '../lib/settingsPreferences';
import { supabase } from '../lib/supabaseClient';

type Where = { coordinates?: SearchCoordinates; town?: string };
type Found = SearchPlace & { open?: string };
const REACH_KM = 50, CLOSE_KM = 0.075;
const plain = (text?: string) => (text || '').toLowerCase().trim();
const kindOf = (labels: any) => categoryName(Array.isArray(labels) ? labels[0] : labels);

/** Places people shared a story about in the last month under one of these words. */
async function fromStories(tags: string[], where: Where): Promise<Found[]> {
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const { data: stories, error } = await supabase.from('place_stories').select('place_id').eq('status', 'active').gte('created_at', since).overlaps('tags', tags);
  if (error) throw error;
  const ids = [...new Set((stories || []).map((story: any) => story.place_id).filter(Boolean))].slice(0, 100); if (!ids.length) return [];
  // A story can point at one of our own places or at one from the big places list.
  const ours = ids.filter(isCanonicalPlaceId), other = ids.filter(id => !isCanonicalPlaceId(id)), rows: Found[] = [];
  if (ours.length) { const { data, error: problem } = await supabase.from('places').select('id, name, tavvy_category, tavvy_subcategory, street, city, region, latitude, longitude, cover_image_url').eq('status', 'active').in('id', ours); if (problem) throw problem; rows.push(...(data || []).map((row: any): Found => ({ ...row, category: row.tavvy_category, subcategory: row.tavvy_subcategory, address: row.street }))); }
  if (other.length) { const { data, error: problem } = await supabase.from('fsq_places_raw').select('fsq_place_id, name, fsq_category_labels, locality, region, address, latitude, longitude').in('fsq_place_id', other).is('date_closed', null); if (problem) throw problem; rows.push(...(data || []).map((row: any): Found => ({ id: `fsq:${row.fsq_place_id}`, name: row.name, category: kindOf(row.fsq_category_labels), city: row.locality, region: row.region, address: row.address, latitude: row.latitude, longitude: row.longitude }))); }
  return rows.map(place => ({ ...place, distance: where.coordinates && place.latitude != null && place.longitude != null ? distanceKm(where.coordinates, place as SearchCoordinates) * 1000 : undefined }))
    .filter(place => where.coordinates ? place.distance !== undefined && place.distance <= REACH_KM * 1000 : !!plain(place.city) && plain(where.town).split(',')[0].trim() === plain(place.city));
}
async function findPlaces(tags: string[], where: Where): Promise<Found[]> {
  const words = tags.slice(0, 5).map(tag => tag.replace(/[_-]+/g, ' ').trim()).filter(Boolean), context = where.coordinates ? { mode: 'current' as const, coordinates: where.coordinates, radiusKm: REACH_KM } : { location: where.town };
  const [stories, ...searches] = await Promise.allSettled([fromStories(tags, where), ...words.map(word => searchAcrossProviders(word, 50, context).then(found => found.places as Found[]))]);
  if (searches.every(result => result.status === 'rejected') && (stories.status === 'rejected' || !stories.value.length)) throw new Error('No provider answered');
  const list: Found[] = [];
  for (const result of [...searches, stories]) if (result.status === 'fulfilled') for (const place of result.value) {
    const same = list.some(kept => kept.id === place.id || (plain(kept.name) === plain(place.name) && kept.latitude != null && place.latitude != null && distanceKm(kept as SearchCoordinates, place as SearchCoordinates) < CLOSE_KM));
    if (!same) list.push(place);
  }
  if (where.coordinates) list.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
  return list.slice(0, 60);
}
/** Only says open or closed when we have full hours and know the local time. */
async function addHours(places: Found[]): Promise<Found[]> {
  const ids = places.map(place => place.id).filter(isCanonicalPlaceId); if (!ids.length) return places;
  const { data, error } = await supabase.from('places').select('id, hours').in('id', ids); if (error) return places;
  const hours = new Map((data || []).map((row: any) => [row.id, row.hours]));
  return places.map(place => hours.get(place.id) ? { ...place, open: openLineFrom(parseHours(hours.get(place.id)).byDow, placeTimeZone(place.latitude, place.longitude)) } : place);
}

export default function QuickFindResultsScreen() {
  const navigation = useNavigation<any>(), route = useRoute<any>(), copy = useReleaseCopy(), word = useCatalogCopy(), said = useReviewWord(), locale = useTranslation().i18n.language || 'en';
  const tags: string[] = Array.isArray(route.params?.tags) ? route.params.tags : [], label: string = route.params?.label || '', tagKey = tags.join('|');
  const [where, setWhere] = useState<Where | null>(null), [asking, setAsking] = useState(true), [refused, setRefused] = useState(false), [town, setTown] = useState('');
  const [places, setPlaces] = useState<Found[] | null>(null), [failed, setFailed] = useState(false), [retry, setRetry] = useState(0), [shown, setShown] = useState(20), [problem, setProblem] = useState(''), turn = useRef(0);
  const locate = async (ask: boolean) => {
    setRefused(false); setAsking(true);
    try {
      const { status } = ask ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') { if (ask) setRefused(true); return; }
      const { coords } = await Location.getCurrentPositionAsync({ mayShowUserSettingsDialog: false, accuracy: Location.Accuracy.Balanced });
      setWhere({ coordinates: { latitude: coords.latitude, longitude: coords.longitude } });
    } catch { setRefused(true); } finally { setAsking(false); }
  };
  // Already said yes to location before? Go straight to the list.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void locate(false); }, []);
  useEffect(() => {
    if (!where) return; const mine = ++turn.current; setPlaces(null); setFailed(false); setShown(20);
    findPlaces(tags, where).then(found => {
      if (mine !== turn.current) return; setPlaces(found);
      void addHours(found).then(full => { if (mine === turn.current) setPlaces(full); }).catch(() => {});
    }).catch(error => { console.warn('[quick find]', error); if (mine === turn.current) setFailed(true); });
    return () => { turn.current++; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [where, tagKey, retry]);
  const directions = (place: Found) => { setProblem(''); const to = place.latitude != null && place.longitude != null ? `${place.latitude},${place.longitude}` : [place.name, place.address, place.city, place.region].filter(Boolean).join(', '); void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(to)}`).catch(() => setProblem('That link did not open. Please try again.')); };
  const another = () => { turn.current++; setWhere(null); setPlaces(null); setFailed(false); setProblem(''); };
  return <StepScreen step={0} of={0} onBack={() => navigation.goBack()} scrollKey={where ? 'list' : 'ask'}>
    <Title kicker={where?.town || (where ? copy('Near you') : undefined)}>{label ? said(label) : copy('Find a place')}</Title>
    {!where ? asking ? <Hint>{copy('Finding you…')}</Hint> : <>
      {refused && <><Note>{copy('Your phone is not sharing your location. Type a town instead.')}</Note><View style={{ height: 18 }} /></>}
      <Field label={copy('City')} value={town} onChangeText={setTown} autoCapitalize="words" returnKeyType="search" onSubmitEditing={() => { if (town.trim()) setWhere({ town: town.trim() }); }} />
      <Main text={copy('Show places')} disabled={!town.trim()} onPress={() => setWhere({ town: town.trim() })} /><Quiet text={copy('Use my location')} onPress={() => void locate(true)} /></>
      : failed ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Main text={copy('Try again')} onPress={() => setRetry(value => value + 1)} /><Quiet text={copy('Look somewhere else')} onPress={another} /></>
      : !places ? <Hint>{copy('Loading…')}</Hint>
      : !places.length ? <><Note>{copy('We do not know any here yet.')}</Note><Main text={copy('Look somewhere else')} onPress={another} /></>
      : <>{places.slice(0, shown).map(place => <PlaceRow key={place.id} name={place.name} photo={place.cover_image_url || place.photo_url} line={[formatDistanceMeters(place.distance), word(categoryName(place.subcategory || place.category)), place.distance === undefined && (place.address || place.city)].filter(Boolean).join(' · ')} note={place.open ? openWords(place.open, copy, locale) : undefined} onPress={() => navigation.navigate('PlaceDetails', { placeId: place.id })} action={{ icon: 'navigate-outline', label: `${copy('Directions')}: ${place.name}`, onPress: () => directions(place) }} />)}
        {!!problem && <Note>{copy(problem)}</Note>}{places.length > shown && <Quiet text={copy('Show more')} onPress={() => setShown(shown + 20)} />}<Quiet text={copy('Look somewhere else')} onPress={another} /></>}
  </StepScreen>;
}
