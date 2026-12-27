/** One ship: what it is like, what is on board, its cabins and its facts. Same as the website. */
import React, { useEffect, useState } from 'react';
import { Alert, Image, Linking, ScrollView, Share, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';
import { useReviewWord } from '../../hooks/useCatalogCopy';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { CRUISE_FACT_DEFINITIONS, CruiseFact, CruiseShipDetail, displayCruiseFacts, formatCruiseFact, safeCruiseUrl, visibleCruisePhoto, visibleCruisePrograms, visibleCruiseVenues } from '../../lib/cruises/catalog';
import { getCruiseDescription, getCruiseShip } from '../../lib/cruises/service';
import { Chip, Chips, Field, Heading, Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from '../steps/StepScreen';
import { StoriesRow } from '../StoriesRow';
import CruisePhotoGallery from './CruisePhotoGallery';
import CruiseReviewPanel from './CruiseReviewPanel';
import LineLogo from './LineLogo';
import { cruiseDay, MAIN_FACTS, metersAndFeet, PROGRAM_KIND, SHIP_FACTS, SHIP_KIND, SHIP_STATUS, shortUrl, sourcesOf, VENUE_KIND } from './words';

const TABS = [['overview', 'Overview'], ['onboard', 'On board'], ['cabins', 'Cabins'], ['info', 'Ship facts']] as const;
export default function CruiseUniverse({ universeId }: { universeId: string }) {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), named = useReviewWord(), c = useStepColors(), locale = useTranslation().i18n.language;
  const [detail, setDetail] = useState<CruiseShipDetail | null>(null), [error, setError] = useState(false), [loading, setLoading] = useState(true), [retry, setRetry] = useState(0), [tab, setTab] = useState('overview'), [query, setQuery] = useState(''), [kind, setKind] = useState('all'), [opened, setOpened] = useState('');
  useEffect(() => { let active = true; setLoading(true); setError(false); void getCruiseShip({ universeId }).then(value => { if (active) setDetail(value); }).catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [universeId, retry]);
  const [description, setDescription] = useState<{ universeId: string; value: string } | null>(null);
  useEffect(() => { let active = true; setDescription(null); getCruiseDescription(universeId).then(value => { if (active) setDescription(value ? { universeId, value } : null); }).catch(() => { if (active) setDescription(null); }); return () => { active = false; }; }, [universeId, retry]);
  const back = () => navigation.goBack();
  if (loading || error || !detail) return <StepScreen step={0} of={0} onBack={back}>{loading ? <Hint>{copy('Loading…')}</Hint> : error ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => setRetry(value => value + 1)} /></> : <><Title>{copy('This ship is no longer listed')}</Title><Main text={copy('See other ships')} onPress={() => navigation.navigate('Cruises')} /></>}</StepScreen>;
  const openUrl = (url: unknown) => { const safe = safeCruiseUrl(url); if (safe) void Linking.openURL(safe).catch(() => Alert.alert(copy('Link unavailable'), copy('That link did not open. Please try again.'))); };
  const { ship, sources } = detail, venues = visibleCruiseVenues(detail), programs = visibleCruisePrograms(detail), facts = displayCruiseFacts(ship, sources), cabins = ship.cabin_categories, image = visibleCruisePhoto(ship);
  const tabs = TABS.filter(([id]) => id === 'onboard' ? venues.length || programs.length : id === 'cabins' ? cabins.length : true), kinds = [...new Set(venues.map(venue => venue.kind))];
  const found = venues.filter(venue => (kind === 'all' || venue.kind === kind) && venue.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const small = { color: c.muted, fontSize: 15, lineHeight: 21, marginTop: 2 }, words = { color: c.text, fontSize: 16, lineHeight: 23, marginTop: 6 }, strong = { color: c.text, fontSize: 17, lineHeight: 23, fontWeight: '700' as const }, panel = { backgroundColor: c.panel, borderRadius: 20, padding: 18 }, card = { ...panel, paddingVertical: 15, marginBottom: 10 }, link = { color: c.link, fontSize: 17, lineHeight: 24, fontWeight: '600' as const };
  const checked = (day: string) => copy('Checked {{date}}').replace('{{date}}', () => cruiseDay(day, locale));
  const shown = (fact: CruiseFact) => { const value = formatCruiseFact(fact, locale); if (fact.key !== 'length_m') return value; const size = metersAndFeet(fact, value, locale); return copy('{{meters}} meters ({{feet}} feet)').replace('{{meters}}', size.meters).replace('{{feet}}', size.feet); };
  const line = (key: string, label: string, value: string, url?: unknown) => <View key={key}>{!!label && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 20 }}>{label}</Text>}{url ? <TouchableOpacity accessibilityRole="link" onPress={() => openUrl(url)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={link}>{value}</Text></TouchableOpacity> : <Text style={{ color: c.text, fontSize: 17, lineHeight: 24, marginTop: 2 }}>{value}</Text>}</View>;
  const factLine = (fact: CruiseFact) => CRUISE_FACT_DEFINITIONS[fact.key].type === 'url' ? line(fact.key, copy(SHIP_FACTS[fact.key]), copy('Open the official page'), fact.value) : line(fact.key, copy(SHIP_FACTS[fact.key]), shown(fact));
  const fold = (id: string, title: string, children: React.ReactNode) => <View style={{ marginTop: 14 }}><TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: opened === id }} onPress={() => setOpened(opened === id ? '' : id)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={link}>{title}</Text></TouchableOpacity>{opened === id && <View style={[panel, { gap: 14 }]}>{children}</View>}</View>;
  /** Where the information on this tab comes from. */
  const credits = (items: { source_ids: string[]; availability_note?: string | null }[]) => { const used = sourcesOf(items, sources).filter(source => safeCruiseUrl(source.url)), notes = [...new Set(items.map(item => item.availability_note).filter(Boolean))] as string[]; return !!used.length && fold(`from-${tab}`, copy('Where this comes from'), <>{used.map(source => <TouchableOpacity key={source.id} accessibilityRole="link" onPress={() => openUrl(source.url)}><Text style={link}>{source.publisher}</Text><Text style={small}>{shortUrl(source.url)}</Text><Text style={small}>{checked(source.checked_at)}</Text></TouchableOpacity>)}{notes.map(note => <Text key={note} style={small}>{note}</Text>)}</>); };
  const main = facts.filter(fact => MAIN_FACTS.includes(fact.key)).slice(0, 4), noted = facts.filter(fact => !!fact.note);
  const share = () => { const url = `https://tavvy.com/app/cruises/${encodeURIComponent(ship.slug)}`; Share.share({ message: `${ship.name}\n${url}`, url }).catch(() => Alert.alert(copy('The link could not be shared. Please try again.'))); };
  return <StepScreen step={0} of={0} onBack={back}>
    {image ? <Image source={{ uri: image.url }} accessibilityLabel={image.alt} style={{ width: '100%', height: 230, borderRadius: 22, marginBottom: 20 }} /> : <View style={{ marginBottom: 16, flexDirection: 'row' }}><LineLogo id={ship.operator_id} name={ship.operator_name} width={104} height={88} /></View>}
    <Title kicker={`${ship.operator_name} · ${copy(SHIP_KIND[ship.kind])}`}>{ship.name}</Title>
    {ship.operating_status === 'announced' && <View style={{ marginTop: -14, marginBottom: 16 }}><Note>{copy('This ship is not sailing yet.')}</Note></View>}
    {description?.universeId === ship.universe_id && <Text style={{ color: c.text, fontSize: 17, lineHeight: 26, marginBottom: 16 }}>{description.value}</Text>}
    <Chips>{!!safeCruiseUrl(ship.official_url) && <Chip text={copy('Official ship website ↗')} onPress={() => openUrl(ship.official_url)} />}<Chip text={copy('Share')} onPress={share} /></Chips>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, marginTop: 24, flexGrow: 0 }} contentContainerStyle={{ gap: 9, paddingHorizontal: 20 }}>{tabs.map(([id, label]) => <Chip key={id} text={copy(label)} on={tab === id} onPress={() => setTab(id)} />)}</ScrollView>
    {tab === 'overview' && <><CruiseReviewPanel ship={ship} />
      {main.length > 0 && <><Heading>{copy('Good to know')}</Heading><View style={[panel, { gap: 14 }]}>{main.map(factLine)}</View></>}
      <CruisePhotoGallery key={ship.id} shipId={ship.id} cover={image} /><View style={{ marginHorizontal: -20 }}><StoriesRow universeId={ship.universe_id} /></View></>}
    {tab === 'onboard' && <>
      {venues.length > 0 && <><Heading>{copy('Places on this ship')}</Heading><View style={{ marginTop: -8, marginBottom: 14 }}><Hint>{copy('These are the places we have checked. The ship may have more.')}</Hint></View>
        {venues.length > 8 && <Field accessibilityLabel={copy('Find a place on this ship')} placeholder={copy('Find a place on this ship')} value={query} onChangeText={setQuery} returnKeyType="search" autoCorrect={false} />}
        {kinds.length > 1 && <View style={{ marginBottom: 14 }}><Chips>{['all', ...kinds].map(id => <Chip key={id} text={id === 'all' ? copy('All') : named(VENUE_KIND[id as keyof typeof VENUE_KIND])} on={kind === id} onPress={() => setKind(id)} />)}</Chips></View>}
        {found.map(venue => <TouchableOpacity key={venue.id} disabled={!venue.place_id} accessibilityRole={venue.place_id ? 'button' : 'text'} onPress={() => navigation.navigate('PlaceDetails', { placeId: venue.place_id })} style={[card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}><View style={{ flex: 1 }}><Text style={strong}>{venue.name}</Text><Text style={small}>{[named(VENUE_KIND[venue.kind]), venue.deck_label, venue.included === null ? '' : copy(venue.included ? 'Included' : 'Additional charge')].filter(Boolean).join(' · ')}</Text>{!!venue.description && <Text style={words}>{venue.description}</Text>}</View>{!!venue.place_id && <Ionicons name="chevron-forward" size={18} color={c.muted} />}</TouchableOpacity>)}
        {!found.length && <><Note>{copy('Nothing matches that. Try another word.')}</Note><Quiet text={copy('Show all')} onPress={() => { setQuery(''); setKind('all'); }} /></>}</>}
      {programs.length > 0 && <><Heading>{copy('Shows and activities')}</Heading><View style={{ marginTop: -8, marginBottom: 14 }}><Hint>{copy('Shows can change from trip to trip. Check with the cruise line before you go.')}</Hint></View>
        {programs.map(program => <View key={program.id} style={card}><Text style={strong}>{program.name}</Text><Text style={small}>{[copy(PROGRAM_KIND[program.kind] || 'Activity'), venues.find(venue => venue.id === program.venue_id)?.name].filter(Boolean).join(' · ')}</Text>{!!program.description && <Text style={words}>{program.description}</Text>}<Text style={small}>{checked(program.as_of)}</Text></View>)}</>}
      {credits([...venues, ...programs])}</>}
    {tab === 'cabins' && <><Heading>{copy('Kinds of cabins')}</Heading>{cabins.map(cabin => <View key={cabin.id} style={card}><Text style={strong}>{cabin.name}</Text>{!!cabin.description && <Text style={words}>{cabin.description}</Text>}{cabin.accessible !== null && <Text style={small}>{copy(cabin.accessible ? 'Has a wheelchair accessible choice' : 'Not listed as wheelchair accessible')}</Text>}</View>)}{credits(cabins)}</>}
    {tab === 'info' && <><Heading>{copy('Ship facts')}</Heading><View style={[panel, { gap: 14 }]}>
      {(ship.operating_status === 'operating' || ship.operating_status === 'announced') && line('status', copy('Is it sailing?'), copy(SHIP_STATUS[ship.operating_status]))}
      {facts.map(factLine)}{!!ship.imo && line('imo', copy('Ship number (IMO)'), ship.imo)}{!!ship.eni && line('eni', copy('Ship number (ENI)'), ship.eni)}</View>
      {ship.name_history.length > 0 && <><Heading>{copy('Names it had before')}</Heading><View style={[panel, { gap: 14 }]}>{ship.name_history.map((old, index) => line(String(index), [old.valid_from, old.valid_until].filter(Boolean).join(' – '), [old.name, old.operator_name].filter(Boolean).join(' · ')))}</View></>}
      {noted.length > 0 && fold('numbers', copy('About these numbers'), noted.map(fact => <View key={fact.key}><Text style={{ color: c.text, fontSize: 16, lineHeight: 22 }}>{copy(SHIP_FACTS[fact.key])}</Text><Text style={small}>{fact.note}</Text><Text style={small}>{checked(fact.as_of)}</Text></View>))}
      {credits([...facts, ...ship.name_history, { source_ids: ship.status_source_ids }])}</>}
  </StepScreen>;
}
