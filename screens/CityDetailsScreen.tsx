/** One city: what it is like, the places in it, and its photos. */
import React, { useEffect, useMemo, useState } from 'react';
import { Image, ScrollView, Share, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import PlaceRow from '../components/PlaceRow';
import { Chip, Chips, Field, Heading, Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useCatalogCopy } from '../hooks/useCatalogCopy';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { categoryName } from '../lib/categoryName';
import { cityPhotos, CityRecord, loadCity, loadCityPlaces } from '../lib/cities';
import { getCoverImageUrl, getThumbnailUrl } from '../lib/imageUtils';
import { supabase } from '../lib/supabaseClient';

type Tab = 'About' | 'Places' | 'Photos';
const firstPhoto = (place: any): string => { const photo = place.cover_image_url || (Array.isArray(place.photos) ? place.photos[0] : ''), url = typeof photo === 'string' ? photo : photo?.url; return typeof url === 'string' ? url : ''; };
export default function CityDetailsScreen() {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), word = useCatalogCopy(), c = useStepColors(), locale = useTranslation().i18n.language || 'en', params = useRoute<any>().params as { cityId?: string; cityName?: string } | undefined, id = params?.cityId;
  const [city, setCity] = useState<CityRecord | null>(null), [state, setState] = useState<'loading' | 'ready' | 'error'>('loading'), [places, setPlaces] = useState<any[] | null>(null), [placesFailed, setPlacesFailed] = useState(false), [retry, setRetry] = useState(0), [placesRetry, setPlacesRetry] = useState(0);
  const [tab, setTab] = useState<Tab>('About'), [text, setText] = useState(''), [kind, setKind] = useState(''), [shown, setShown] = useState(20), [notShared, setNotShared] = useState(false);
  useEffect(() => {
    let active = true; setState('loading'); setCity(null); setText(''); setKind(''); setTab('About');
    (id ? loadCity(supabase, id) : Promise.resolve(null)).then(record => { if (!active) return; setCity(record); if (record && !record.description && !record.culture && !record.history) setTab('Places'); setState('ready'); }).catch(() => { if (active) setState('error'); });
    return () => { active = false; };
  }, [id, retry]);
  useEffect(() => {
    let active = true; setPlaces(null); setPlacesFailed(false); if (!city) return;
    loadCityPlaces(supabase, city).then(rows => { if (active) setPlaces(rows); }).catch(() => { if (active) setPlacesFailed(true); });
    return () => { active = false; };
  }, [city, placesRetry]);
  // The kinds this city really has, most common first.
  const kinds = useMemo(() => { const count = new Map<string, number>(); for (const place of places || []) if (place.tavvy_category) count.set(place.tavvy_category, (count.get(place.tavvy_category) || 0) + 1); return [...count].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name]) => name); }, [places]);
  const query = text.trim().toLowerCase(), visible = useMemo(() => (places || []).filter(place => (!kind || place.tavvy_category === kind) && (!query || `${place.name} ${place.street || ''}`.toLowerCase().includes(query))), [places, kind, query]);
  const back = () => navigation.goBack(), problem = (again: () => void) => <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={again} /></>;
  if (state !== 'ready') return <StepScreen step={0} of={0} onBack={back}>{!!params?.cityName && <Title>{params.cityName}</Title>}{state === 'loading' ? <Hint>{copy('Loading…')}</Hint> : problem(() => setRetry(value => value + 1))}</StepScreen>;
  if (!city) return <StepScreen step={0} of={0} onBack={back}><Title>{copy('This city is no longer listed')}</Title><Main text={copy('See other cities')} onPress={() => navigation.navigate('CitiesBrowse')} /></StepScreen>;
  const photos = cityPhotos(city), tabs: Tab[] = photos.length > 1 ? ['About', 'Places', 'Photos'] : ['About', 'Places'];
  const about = ([['What it is like', city.culture], ['History', city.history], ['Best time to visit', city.best_time_to_visit], ['Weather', city.weather_summary], ['Time zone', city.timezone]] as const).filter(([, value]) => !!value);
  const share = () => { setNotShared(false); Share.share({ message: `${city.name}\nhttps://tavvy.com/app/city/${city.slug || city.id}` }).catch(() => setNotShared(true)); }, body = { color: c.text, fontSize: 17, lineHeight: 26 };
  return <StepScreen step={0} of={0} onBack={back}>
    {!!photos.length && <Image source={{ uri: getCoverImageUrl(photos[0]) }} style={{ width: '100%', height: 220, borderRadius: 22, marginBottom: 20 }} />}
    <Title kicker={[...new Set([city.state || city.region, city.country].filter(Boolean))].join(', ')}>{city.name}</Title>
    <Chips>{tabs.map(name => <Chip key={name} text={copy(name)} on={tab === name} onPress={() => setTab(name)} />)}<Chip text={copy('Share')} onPress={share} /></Chips>{notShared && <Note>{copy('The link could not be shared. Please try again.')}</Note>}
    <View style={{ height: 20 }} />
    {tab === 'About' && <>{!!city.description && <Text style={body}>{city.description}</Text>}{city.population != null && <Text style={[body, { marginTop: city.description ? 12 : 0 }]}>{copy('{{count}} people live here').replace('{{count}}', city.population.toLocaleString(locale))}</Text>}
      {about.map(([label, value]) => <View key={label}><Heading>{copy(label)}</Heading><Text style={body}>{value}</Text></View>)}
      {!city.description && !about.length && <Note>{copy('We have not written about this city yet. You can still look at its places.')}</Note>}
      <Main text={copy('See places here')} onPress={() => setTab('Places')} /></>}
    {tab === 'Places' && (placesFailed ? problem(() => setPlacesRetry(value => value + 1)) : !places ? <Hint>{copy('Loading…')}</Hint> : !places.length ? <Note>{copy('No places in this city yet.')}</Note> : <>
      {places.length > 6 && <Field accessibilityLabel={copy('Search')} placeholder={copy('Search')} value={text} onChangeText={value => { setText(value); setShown(20); }} returnKeyType="search" />}
      {kinds.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -20, marginBottom: 18, flexGrow: 0 }} contentContainerStyle={{ gap: 9, paddingHorizontal: 20 }}>{kinds.map(name => <Chip key={name} text={word(categoryName(name))} on={kind === name} onPress={() => { setKind(kind === name ? '' : name); setShown(20); }} />)}</ScrollView>}
      {visible.slice(0, shown).map(place => <PlaceRow key={place.id} name={place.name} photo={getThumbnailUrl(firstPhoto(place))} line={[!!place.tavvy_category && word(categoryName(place.tavvy_category)), place.street].filter(Boolean).join(' · ')} onPress={() => navigation.navigate('PlaceDetails', { placeId: place.id })} />)}
      {!visible.length && <Note>{copy('Nothing matches that. Try another word.')}</Note>}{visible.length > shown && <Quiet text={copy('Show more')} onPress={() => setShown(shown + 20)} />}</>)}
    {tab === 'Photos' && photos.slice(1).map(url => <Image key={url} source={{ uri: getCoverImageUrl(url) }} style={{ width: '100%', height: 230, borderRadius: 20, marginBottom: 12 }} />)}
  </StepScreen>;
}
