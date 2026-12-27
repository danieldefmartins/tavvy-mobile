/** Find places by what people say about them: pick words, or say what matters for a meal. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { withScreenErrorBoundary } from '../components/ScreenErrorBoundary';
import { Chip, Chips, Field, Heading, Hint, Main, Note, Quiet, Row, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useReviewWord } from '../hooks/useCatalogCopy';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { DINING_NEEDS, fetchDiscoveryEvidence, matchNeed } from '../lib/discoveryEvidence';
import { isCurrentWarning, normalizeEvidenceText } from '../lib/placeEvidence';
import { searchAcrossProviders } from '../lib/placeSearch';
import { ReviewCategory } from '../lib/signalService';
import { supabase } from '../lib/supabaseClient';

/** The same word can exist once per kind of place; people see it, and pick it, once. */
interface Said { key: string; label: string; kind: ReviewCategory; ids: string[] }
interface Result { id: string; name: string; where: string; good: string[]; careful: string[]; people: number }
const GROUPS: [ReviewCategory, string][] = [['best_for', 'Good'], ['vibe', 'Feels like'], ['heads_up', 'Know before you go']], PAGE = 1000, FEW = 8;
const address = (...parts: (string | null | undefined)[]) => [...new Set(parts.map(part => part?.trim()).filter(Boolean))].join(', ');

async function loadWords(): Promise<Said[]> {
  const { data, error } = await supabase.from('review_items').select('id, label, signal_type').eq('is_active', true).in('signal_type', ['best_for', 'vibe', 'heads_up']).order('label');
  if (error) throw error;
  const found = new Map<string, Said>();
  for (const item of (data || []) as any[]) { const key = `${item.signal_type}:${String(item.label).trim().toLowerCase()}`, had = found.get(key); if (had) had.ids.push(item.id); else found.set(key, { key, label: item.label, kind: item.signal_type, ids: [item.id] }); }
  // Words used for the most kinds of places come first.
  return [...found.values()].sort((a, b) => b.ids.length - a.ids.length || a.label.localeCompare(b.label));
}
/** Places where people said every picked word, most people first. */
async function placesByWords(picked: Said[]): Promise<Result[]> {
  const wordOf = new Map(picked.flatMap(word => word.ids.map(id => [id, word.key] as const))), places = new Map<string, Map<string, Set<string>>>();
  for (let from = 0; from < 20 * PAGE; from += PAGE) {
    const { data, error } = await supabase.from('place_review_signal_taps').select('id, place_id, signal_id, review_id').in('signal_id', [...wordOf.keys()]).order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    for (const tap of (data || []) as any[]) { const words = places.get(tap.place_id) || new Map<string, Set<string>>(), key = wordOf.get(tap.signal_id)!; places.set(tap.place_id, words.set(key, (words.get(key) || new Set<string>()).add(tap.review_id))); }
    if (!data || data.length < PAGE) break;
  }
  const best = [...places].filter(([, words]) => picked.every(word => words.has(word.key))).map(([id, words]) => ({ id, people: [...words.values()].reduce((sum, reviews) => sum + reviews.size, 0) })).sort((a, b) => b.people - a.people).slice(0, 50);
  if (!best.length) return [];
  const { data, error } = await supabase.from('places').select('id, name, street, city').in('id', best.map(place => place.id)); if (error) throw error;
  const rows = new Map(((data || []) as any[]).map(row => [row.id, row])), labels = (kinds: ReviewCategory[]) => picked.filter(word => kinds.includes(word.kind)).map(word => word.label);
  return best.filter(place => rows.get(place.id)?.name).map(place => { const row = rows.get(place.id); return { id: place.id, name: row.name, where: address(row.street, row.city), good: labels(['best_for', 'vibe']), careful: labels(['heads_up']), people: place.people }; });
}
/** Restaurants in a city; the ones people said this about lately come first. */
async function placesToEat(needId: string, city: string): Promise<{ results: Result[]; unknown: boolean }> {
  const need = DINING_NEEDS.find(item => item.id === needId)!, { places } = await searchAcrossProviders('restaurants', 50, { location: city });
  const evidence = await fetchDiscoveryEvidence(places.map(place => ({ id: place.id, category: place.tavvy_category || place.category })));
  const results = places.map(place => {
    const known = evidence.get(place.id), usable = !!known && known.dataStatus !== 'unavailable' && known.recentReviewers > 0;
    const good = usable ? [...known!.goodSignals, ...known!.vibeSignals].filter(signal => need.positive.test(normalizeEvidenceText(signal.label))).map(signal => signal.label) : [];
    const careful = usable ? known!.warnings.filter(warning => isCurrentWarning(warning) && need.opposing.test(normalizeEvidenceText(`${warning.slug} ${warning.label}`))).map(warning => warning.label) : [];
    return { id: place.id, name: place.name, where: address(place.address, place.city), good: [...new Set(good)], careful: [...new Set(careful)], people: matchNeed(known, needId).score };
  }).sort((a, b) => Number(!!b.good.length) - Number(!!a.good.length) || b.people - a.people);
  return { results, unknown: !!places.length && places.every(place => (evidence.get(place.id)?.dataStatus ?? 'unavailable') === 'unavailable') };
}

function SignalSearchScreen() {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), said = useReviewWord(), c = useStepColors();
  const [view, setView] = useState<'words' | 'places' | 'meal' | 'restaurants'>('words'), [words, setWords] = useState<Said[] | null>(null), [failed, setFailed] = useState(false), [query, setQuery] = useState(''), [open, setOpen] = useState<string[]>([]);
  const [picked, setPicked] = useState<Said[]>([]), [need, setNeed] = useState(''), [city, setCity] = useState(''), [results, setResults] = useState<Result[] | null>(null), [unknown, setUnknown] = useState(false), [broken, setBroken] = useState(false), [shown, setShown] = useState(20), turn = useRef(0);
  const load = () => { setFailed(false); loadWords().then(setWords).catch(error => { console.warn('[words]', error); setFailed(true); }); };
  useEffect(() => { load(); return () => { turn.current++; }; }, []);
  const run = (task: () => Promise<{ results: Result[]; unknown?: boolean }>) => { const mine = ++turn.current; setResults(null); setBroken(false); setUnknown(false); setShown(20); task().then(found => { if (mine === turn.current) { setResults(found.results); setUnknown(!!found.unknown); } }).catch(error => { console.warn('[find by words]', error); if (mine === turn.current) setBroken(true); }); };
  const findByWords = (list: Said[]) => { setView('places'); run(async () => ({ results: await placesByWords(list) })); };
  const findToEat = () => { setView('restaurants'); run(() => placesToEat(need, city.trim())); };
  const toggle = (word: Said) => setPicked(list => list.some(item => item.key === word.key) ? list.filter(item => item.key !== word.key) : [...list, word]);
  const drop = (word: Said) => { const left = picked.filter(item => item.key !== word.key); setPicked(left); if (left.length) findByWords(left); else back(); };
  const back = () => { if (view === 'words') { navigation.goBack(); return; } turn.current++; setView(view === 'restaurants' ? 'meal' : 'words'); };
  const typed = query.trim().toLowerCase(), matches = useMemo(() => (words || []).filter(word => !typed || word.label.toLowerCase().includes(typed) || said(word.label).toLowerCase().includes(typed)), [words, typed, said]);

  const card = (place: Result) => <TouchableOpacity key={place.id} accessibilityRole="button" onPress={() => navigation.navigate('PlaceDetails', { placeId: place.id })} style={{ backgroundColor: c.panel, borderRadius: 18, padding: 16, marginBottom: 9 }}>
    <Text style={{ color: c.text, fontSize: 17, lineHeight: 23, fontWeight: '700' }}>{place.name}</Text>{!!place.where && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21, marginTop: 2 }}>{place.where}</Text>}
    {view === 'restaurants' && !!place.good.length && <Text style={{ color: c.text, fontSize: 16, lineHeight: 23, marginTop: 6 }}>{place.good.map(said).join(', ')}</Text>}
    {view === 'restaurants' && !!place.careful.length && <Text style={{ color: c.muted, fontSize: 16, lineHeight: 23, marginTop: 4 }}>{`${said('Know before you go')}: ${place.careful.map(said).join(', ')}`}</Text>}
  </TouchableOpacity>;
  const waiting = broken ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Main text={copy('Try again')} onPress={() => view === 'restaurants' ? findToEat() : findByWords(picked)} /></> : <Hint>{copy('Loading…')}</Hint>;
  const list = results?.slice(0, shown) || [], more = !!results && results.length > shown && <Quiet text={copy('Show more')} onPress={() => setShown(shown + 20)} />;

  if (view === 'places') return <StepScreen step={0} of={0} scrollKey={view} onBack={back}>
    <Title>{copy('Places where people said this')}</Title>
    <Chips>{picked.map(word => <Chip key={word.key} on text={`${said(word.label)}  ×`} onPress={() => drop(word)} />)}</Chips><View style={{ height: 18 }} />
    {broken || !results ? waiting : results.length ? <>{list.map(card)}{more}</> : <><Note>{copy(picked.length > 1 ? 'No place has all of these words yet. Take one away and try again.' : 'No one has said this about a place yet. Try another word.')}</Note><Main text={copy('Pick other words')} onPress={back} /></>}
  </StepScreen>;

  if (view === 'meal') return <StepScreen step={0} of={0} scrollKey={view} onBack={back}>
    <Title>{copy('What matters for this meal?')}</Title>
    <Chips>{DINING_NEEDS.map(item => <Chip key={item.id} text={copy(item.label)} on={need === item.id} onPress={() => setNeed(item.id)} />)}</Chips><View style={{ height: 24 }} />
    <Field label={copy('City')} value={city} onChangeText={setCity} autoCapitalize="words" returnKeyType="search" onSubmitEditing={() => { if (need && city.trim()) findToEat(); }} />
    <Main text={copy('Find a place to eat')} disabled={!need || !city.trim()} onPress={findToEat} />
  </StepScreen>;

  if (view === 'restaurants') { const yes = list.filter(place => place.good.length), rest = list.filter(place => !place.good.length), label = DINING_NEEDS.find(item => item.id === need)?.label || '';
    return <StepScreen step={0} of={0} scrollKey={view} onBack={back}><Title kicker={city.trim()}>{copy(label)}</Title>
      {broken || !results ? waiting : !results.length ? <><Note>{copy('We found no places to eat there. Check the city name or try one nearby.')}</Note><Main text={copy('Change the city')} onPress={back} /></>
        : <>{unknown && <Note>{copy('We could not load what people say. Here are places to eat in this city.')}</Note>}{!unknown && !results[0].good.length && <Note>{copy('No one has said this about a place here lately.')}</Note>}
          {yes.map(card)}{!!rest.length && <><Heading>{copy('Other places to eat')}</Heading>{rest.map(card)}</>}{more}</>}
    </StepScreen>; }

  return <StepScreen step={0} of={0} scrollKey={view} onBack={back}>
    <Title>{copy('Find a place by what people say')}</Title>
    <Row icon="restaurant-outline" text={copy('Find a place to eat')} onPress={() => setView('meal')} />
    {failed ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={load} /></> : !words ? <Hint>{copy('Loading…')}</Hint> : <>
      <Heading>{copy('Or pick the words that matter to you')}</Heading><Field accessibilityLabel={copy('Find a word')} placeholder={copy('Find a word')} value={query} onChangeText={setQuery} autoCorrect={false} />
      {!!typed && !matches.length && <Note>{copy('Nothing matches that. Try another word.')}</Note>}
      {GROUPS.map(([kind, title]) => { const all = matches.filter(word => word.kind === kind), full = open.includes(kind), few = full ? all : all.filter((word, at) => at < FEW || picked.some(item => item.key === word.key)); return !!all.length && <View key={kind}><Heading>{said(title)}</Heading><Chips>{few.map(word => <Chip key={word.key} text={said(word.label)} on={picked.some(item => item.key === word.key)} onPress={() => toggle(word)} />)}</Chips>{all.length > FEW && <Quiet text={copy(full ? 'Show less' : 'More words')} onPress={() => setOpen(full ? open.filter(item => item !== kind) : [...open, kind])} />}</View>; })}
      <Main text={copy('Show places')} disabled={!picked.length} onPress={() => findByWords(picked)} />{!!picked.length && <Quiet text={copy('Clear')} onPress={() => setPicked([])} />}</>}
  </StepScreen>;
}
export default withScreenErrorBoundary(SignalSearchScreen, 'SignalSearchScreen');
