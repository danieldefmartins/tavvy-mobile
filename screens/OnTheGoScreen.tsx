/** Food trucks and other businesses that move around: who is out now, and who is coming. Same as the website. */
import { streetMapProps, TILES_IN_STYLE } from '../lib/streetMap';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, Text, TouchableOpacity, View } from 'react-native';
import MapLibreGL from '@maplibre/maplibre-react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import OnTheGoBusinessDetails from '../components/OnTheGoBusinessDetails';
import OnTheGoOwner from '../components/OnTheGoOwner';
import { LiveLine } from '../components/OnTheGoStatus';
import { Chip, Chips, Field, Heading, Hint, Main, Note, Quiet, Row, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useCatalogCopy } from '../hooks/useCatalogCopy';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { BUSINESS_FILTERS, businessDirections, businessPoint, distanceKm, matchesBusiness, MobileBusiness, safeBusinessUrl, selectBusinesses } from '../lib/onthego';
import { clockWords, stopWords } from '../lib/onthegoWords';
import { formatDistanceMeters } from '../lib/settingsPreferences';
import { useOnTheGoDiscovery } from '../lib/useOnTheGoDiscovery';

export default function OnTheGoScreen() {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), word = useCatalogCopy(), c = useStepColors(), locale = useTranslation().i18n.language || 'en';
  const discovery = useOnTheGoDiscovery(`${process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://scasgwrikoqdwlwlwcff.supabase.co'}/functions/v1/live-onthego-map-data?include_scheduled=true`), all = discovery.businesses;
  const [here, setHere] = useState<[number, number] | null>(null), [locating, setLocating] = useState(false), [refused, setRefused] = useState(false), [filter, setFilter] = useState('all'), [query, setQuery] = useState(''), [map, setMap] = useState(false), [shown, setShown] = useState(20), [selected, setSelected] = useState(''), [mine, setMine] = useState(false);
  const locate = async () => { if (here) { setHere(null); return; } setRefused(false); setLocating(true); try { if ((await Location.requestForegroundPermissionsAsync()).status !== 'granted') throw new Error(); const { coords } = await Location.getCurrentPositionAsync({ mayShowUserSettingsDialog: false, accuracy: Location.Accuracy.Balanced }); setHere([coords.latitude, coords.longitude]); } catch { setRefused(true); } finally { setLocating(false); } };
  const visible = useMemo(() => selectBusinesses(all, filter, query, here, !!here), [all, filter, query, here]);
  // Only offer kinds that are really out there.
  const kinds = useMemo(() => BUSINESS_FILTERS.filter(([id]) => !['all', 'live', 'scheduled'].includes(id) && all.some(item => matchesBusiness(item, id))), [all]);
  const open = (item: MobileBusiness) => item.canonical_place_id ? navigation.navigate('PlaceDetails', { placeId: item.canonical_place_id, mobileBusinessId: item.tavvy_place_id }) : setSelected(item.tavvy_place_id);
  if (mine) return <OnTheGoOwner onClose={() => { setMine(false); void discovery.refresh(); }} />;
  if (selected) return <OnTheGoBusinessDetails id={selected} onClose={() => setSelected('')} />;
  const card = (item: MobileBusiness) => { const point = businessPoint(item), directions = businessDirections(item), phone = safeBusinessUrl(item.phone, 'phone'), stop = item.next_event, spot = item.is_live ? item.session_address || item.location_label : [stop?.location_address?.startsWith(stop.location_name) ? '' : stop?.location_name, stop?.location_address].filter(Boolean).join(', ');
    return <View key={item.tavvy_place_id} style={{ backgroundColor: c.panel, borderRadius: 20, padding: 16, marginBottom: 12, gap: 5 }}>
      <TouchableOpacity accessibilityRole="button" onPress={() => open(item)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 5 }}><View style={{ width: 46, height: 46, borderRadius: 14, overflow: 'hidden', backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}>{item.cover_image_url ? <Image source={{ uri: item.cover_image_url }} style={{ width: 46, height: 46 }} /> : <Ionicons name="storefront-outline" size={22} color={c.link} />}</View><View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17, lineHeight: 23, fontWeight: '600' }}>{item.place_name}</Text><Text style={{ color: c.muted, fontSize: 15, lineHeight: 21 }}>{[word(item.subcategory || item.category || 'Mobile Services'), here && point && formatDistanceMeters(distanceKm(here, point) * 1000)].filter(Boolean).join(' · ')}</Text></View></TouchableOpacity>
      {item.is_live ? <LiveLine text={copy('Here until {{time}}').replace('{{time}}', clockWords(item.scheduled_end_at!, locale))} /> : !!stop && <Text style={{ color: c.link, fontSize: 16, lineHeight: 22, fontWeight: '700' }}>{stopWords(stop.scheduled_start, stop.scheduled_end, copy, locale)}</Text>}
      {!!spot && <Text style={{ color: c.text, fontSize: 16, lineHeight: 22 }}>{spot}</Text>}{!!item.today_note && <Text style={{ color: c.text, fontSize: 16, lineHeight: 22 }}>{item.today_note}</Text>}
      {(!!directions || !!phone) && <View style={{ marginTop: 8 }}><Chips>{!!directions && <Small text={copy('Directions')} onPress={() => void Linking.openURL(directions).catch(() => {})} />}{!!phone && <Small text={copy('Call')} onPress={() => void Linking.openURL(phone).catch(() => {})} />}</Chips></View>}
    </View>; };
  return <StepScreen step={0} of={0} scrollKey="out" onBack={() => navigation.goBack()}>
    {discovery.loading ? <Hint>{copy('Loading…')}</Hint> : <>
      {!!discovery.error && <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => void discovery.refresh()} /></>}
      {!all.length ? !discovery.error && <><Title kicker={copy('On The Go')}>{copy('No one is out right now')}</Title><Text style={{ color: c.text, fontSize: 17, lineHeight: 25, marginTop: -8 }}>{copy('When a food truck or mobile service shares its spot, it shows up here with the way to get there.')}</Text></> : <>
        <Title kicker={copy('On The Go')}>{copy('Who is out today')}</Title>
        {all.length > 6 && <Field accessibilityLabel={copy('Search')} placeholder={copy('Search')} value={query} onChangeText={setQuery} returnKeyType="search" />}
        <Chips><Chip text={copy(locating ? 'Finding you…' : 'Near me')} on={!!here} onPress={() => void locate()} /><Chip text={copy('Map')} on={map} onPress={() => setMap(!map)} />{kinds.length > 1 && kinds.map(([id, label]) => <Chip key={id} text={word(label)} on={filter === id} onPress={() => setFilter(filter === id ? 'all' : id)} />)}</Chips>
        {refused && <Note>{copy('Your phone is not sharing your location. Everyone who is out is shown instead.')}</Note>}
        {map && <TruckMap businesses={visible} here={here} onOpen={open} />}<View style={{ height: 18 }} />
        {visible.length ? visible.slice(0, shown).map(card) : <><Note>{copy(here ? 'No one is out near you right now.' : 'Nothing matches that. Try another word.')}</Note><Main text={copy('Show everyone')} onPress={() => { setHere(null); setFilter('all'); setQuery(''); }} /></>}
        {visible.length > shown && <Quiet text={copy('Show more')} onPress={() => setShown(shown + 20)} />}</>}
      {all.length ? <><Heading>{copy('Do you have a food truck or mobile service?')}</Heading><Row text={copy('Share where my business is')} onPress={() => setMine(true)} /></> : <Main text={copy('Share where my business is')} onPress={() => setMine(true)} />}</>}
  </StepScreen>;
}
const Small = ({ text, onPress }: { text: string; onPress: () => void }) => { const c = useStepColors(); return <TouchableOpacity accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 17, justifyContent: 'center', backgroundColor: c.soft }}><Text style={{ color: c.text, fontSize: 16 }}>{text}</Text></TouchableOpacity>; };
function TruckMap({ businesses, here, onOpen }: { businesses: MobileBusiness[]; here: [number, number] | null; onOpen: (item: MobileBusiness) => void }) {
  const camera = useRef<React.ElementRef<typeof MapLibreGL.Camera>>(null), c = useStepColors(), [picked, setPicked] = useState('');
  const pins = businesses.map(item => ({ item, point: businessPoint(item) })).filter((pin): pin is { item: MobileBusiness; point: [number, number] } => !!pin.point), key = JSON.stringify([pins.map(pin => [pin.item.tavvy_place_id, pin.point]), here]), chosen = pins.find(pin => pin.item.tavvy_place_id === picked)?.item;
  useEffect(() => {
    const points = pins.map(pin => pin.point); if (here) points.push(here);
    const lats = points.map(point => point[0]), lngs = points.map(point => point[1]);
    if (points.length === 1) camera.current?.setCamera({ centerCoordinate: [lngs[0], lats[0]], zoomLevel: 13, animationDuration: 400 });
    else if (points.length > 1) camera.current?.fitBounds([Math.max(...lngs), Math.max(...lats)], [Math.min(...lngs), Math.min(...lats)], 50, 400);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const pin = (id: string, point: [number, number], color: string, size: number, press?: () => void) => <MapLibreGL.PointAnnotation key={id} id={id} coordinate={[point[1], point[0]]} onSelected={press}><View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, borderWidth: 3, borderColor: '#fff' }} /></MapLibreGL.PointAnnotation>;
  return <><View style={{ height: 340, borderRadius: 20, overflow: 'hidden', marginTop: 14 }}><MapLibreGL.MapView style={{ flex: 1 }} {...streetMapProps('https://tile.openstreetmap.org/{z}/{x}/{y}.png')} logoEnabled={false} attributionEnabled>
    {!TILES_IN_STYLE && <MapLibreGL.RasterSource id="onthego-raster" tileUrlTemplates={['https://tile.openstreetmap.org/{z}/{x}/{y}.png']} tileSize={256}><MapLibreGL.RasterLayer id="onthego-layer" sourceID="onthego-raster" style={{}} /></MapLibreGL.RasterSource>}
    <MapLibreGL.Camera ref={camera} defaultSettings={{ centerCoordinate: here ? [here[1], here[0]] : [-98, 39], zoomLevel: here ? 11 : 3 }} />
    {here && pin('onthego-user', here, '#2563eb', 20)}{pins.map(({ item, point }) => pin(item.tavvy_place_id, point, item.is_live ? '#0b6b57' : '#6c2496', 30, () => setPicked(item.tavvy_place_id)))}
  </MapLibreGL.MapView></View>{chosen && <View style={{ marginTop: 10 }}><Row text={chosen.place_name} onPress={() => onOpen(chosen)} /></View>}</>;
}
