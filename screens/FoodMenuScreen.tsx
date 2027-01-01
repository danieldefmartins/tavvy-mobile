/** Find a dish, or a restaurant that shares its menu. Same as the website. */
import React, { useEffect, useRef, useState } from 'react';
import { Image, Keyboard, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import * as Location from 'expo-location';
import { Chip, Chips, Field, Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { FoodMenuPlace, FoodMenuResult, FoodMenuSearch, searchFoodMenuPlaces, searchFoodMenus } from '../lib/foodMenu';
import { formatDistanceMeters, getCachedAppSettings } from '../lib/settingsPreferences';

type MenuMode = 'dishes' | 'restaurants';
type Center = { latitude: number; longitude: number };
// How far to look: [kilometres to search, number to show].
const FAR = { km: [[5, 5], [10, 10], [25, 25], [50, 50], [100, 100]], miles: [[8, 5], [16, 10], [25, 15], [50, 30], [100, 60]] };

export default function FoodMenuScreen() {
  const navigation = useNavigation<any>(), route = useRoute<any>(), copy = useReleaseCopy(), c = useStepColors(), unit = getCachedAppSettings().distanceUnit;
  const [mode, setMode] = useState<MenuMode>(route.params?.mode === 'restaurants' ? 'restaurants' : 'dishes'), modeRef = useRef(mode);
  const [query, setQuery] = useState(''), [city, setCity] = useState(''), [center, setCenter] = useState<Center>(), [radius, setRadius] = useState(25), [locating, setLocating] = useState(false), [refused, setRefused] = useState(false);
  const [items, setItems] = useState<FoodMenuResult[]>([]), [places, setPlaces] = useState<FoodMenuPlace[]>([]), [error, setError] = useState(''), [loading, setLoading] = useState(true), [more, setMore] = useState(false);
  const request = useRef(0), activeSearch = useRef<FoodMenuSearch>({});
  async function search(append = false, changed: { center?: Center | null; radius?: number } = {}) {
    const current = ++request.current, spot = 'center' in changed ? changed.center : center, restaurants = modeRef.current === 'restaurants';
    const options = append ? activeSearch.current : { query, city: spot ? '' : city, ...(spot || {}), radiusKm: changed.radius ?? radius };
    if (!append) { activeSearch.current = options; setItems([]); setPlaces([]); setMore(false); }
    setLoading(true); setError('');
    try {
      const offset = !append ? 0 : restaurants ? places.length : items.length;
      if (restaurants) { const rows = await searchFoodMenuPlaces({ ...options, offset }); if (current !== request.current) return; setPlaces(old => append ? [...old, ...rows] : rows); setMore(rows.length === 30); }
      else { const rows = await searchFoodMenus({ ...options, offset }); if (current !== request.current) return; setItems(old => append ? [...old, ...rows] : rows); setMore(rows.length === 30); }
    } catch (failure) { if (current === request.current) setError((failure as Error).message); }
    finally { if (current === request.current) setLoading(false); }
  }
  const switchMode = (next: MenuMode) => { if (next === modeRef.current) return; modeRef.current = next; setMode(next); void search(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void search(); return () => { request.current++; }; }, []);
  // Opening this screen again with another mode (a link from another screen) switches it.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (route.params?.mode === 'restaurants' || route.params?.mode === 'dishes') switchMode(route.params.mode); }, [route.params?.mode]);
  const nearby = async () => {
    setRefused(false); if (center) { setCenter(undefined); void search(false, { center: null }); return; }
    setLocating(true);
    try { if ((await Location.requestForegroundPermissionsAsync()).status !== 'granted') throw new Error(); const { coords } = await Location.getCurrentPositionAsync({ mayShowUserSettingsDialog: false, accuracy: Location.Accuracy.Balanced }), next = { latitude: coords.latitude, longitude: coords.longitude }; setCenter(next); setCity(''); void search(false, { center: next }); }
    catch { setRefused(true); } finally { setLocating(false); }
  };
  const restaurants = mode === 'restaurants', found = restaurants ? places.length : items.length, body = { color: c.muted, fontSize: 15, lineHeight: 21 } as const;
  const where = (row: { city: string | null; state: string | null; distance_km: number | null }) => [[row.city, row.state].filter(Boolean).join(', '), row.distance_km != null && formatDistanceMeters(row.distance_km * 1000)].filter(Boolean).join(' · ');
  const card = (id: string, image: string | null, title: string, press: () => void, children: React.ReactNode) => <TouchableOpacity key={id} accessibilityRole="button" onPress={press} style={{ flexDirection: 'row', gap: 14, backgroundColor: c.panel, borderRadius: 20, padding: 16, marginBottom: 12 }}>
    {!!image && <Image source={{ uri: image }} style={{ width: 72, height: 72, borderRadius: 16, backgroundColor: c.soft }} />}<View style={{ flex: 1, minWidth: 0, gap: 3 }}><Text style={{ color: c.text, fontSize: 18, lineHeight: 24, fontWeight: '700' }}>{title}</Text>{children}</View></TouchableOpacity>;
  return <StepScreen step={0} of={0} scrollKey="menus" onBack={() => navigation.goBack()}>
    <Title>{copy(restaurants ? 'Restaurants that share their menu' : 'What would you like to eat?')}</Title>
    <Chips><Chip text={copy('Dishes')} on={!restaurants} onPress={() => switchMode('dishes')} /><Chip text={copy('Restaurants')} on={restaurants} onPress={() => switchMode('restaurants')} /></Chips><View style={{ height: 18 }} />
    <Field accessibilityLabel={copy(restaurants ? 'Restaurant or dish' : 'Dish')} placeholder={copy(restaurants ? 'Restaurant or dish' : 'Try chicken parmesan or fish tacos')} maxLength={120} returnKeyType="search" value={query} onChangeText={setQuery} onSubmitEditing={() => void search()} />
    {!center && <Field accessibilityLabel={copy('City or ZIP code')} placeholder={copy('City or ZIP code')} maxLength={120} returnKeyType="search" value={city} onChangeText={setCity} onSubmitEditing={() => void search()} />}
    <Chips><Chip text={copy(locating ? 'Finding you…' : 'Near me')} on={!!center} onPress={() => { if (!locating) void nearby(); }} />{!!center && FAR[unit === 'km' ? 'km' : 'miles'].map(([km, shown]) => <Chip key={km} text={`${shown} ${unit === 'km' ? 'km' : 'mi'}`} on={radius === km} onPress={() => { setRadius(km); void search(false, { radius: km }); }} />)}</Chips>
    {refused && <Note>{copy('Your phone is not sharing your location. Type a town instead.')}</Note>}
    <Main text={copy('Search')} disabled={loading} onPress={() => { Keyboard.dismiss(); void search(); }} /><View style={{ height: 22 }} />
    {!!error && <Note>{copy(error)}</Note>}
    {!loading && !error && !found && <Note>{copy(restaurants ? 'No menus here yet. Try another town.' : 'No dishes found. Try another word or another town.')}</Note>}
    {restaurants ? places.map(place => card(place.place_id, place.cover_image_url, place.place_name, () => navigation.navigate('MenuGallery', { placeId: place.place_id, placeName: place.place_name, view: 'list' }), <>{!!where(place) && <Text style={body}>{where(place)}</Text>}{place.sample_dishes.length > 0 && <Text style={{ ...body, color: c.text }}>{place.sample_dishes.join(' · ')}</Text>}</>))
      : items.map(item => { const price = item.price_label || (item.price != null ? Number(item.price).toFixed(2) : ''); return card(item.id, item.image_url, item.item_name, () => navigation.navigate('MenuGallery', { placeId: item.place_id, placeName: item.place_name, dishId: item.id, view: 'list' }), <><Text style={{ ...body, color: c.text, fontSize: 16 }}>{item.place_name}</Text>{!!where(item) && <Text style={body}>{where(item)}</Text>}{!!item.dish_type && item.dish_type !== item.item_name && <Text style={body}>{item.dish_type}</Text>}{!!item.description && <Text numberOfLines={3} style={body}>{item.description}</Text>}{!!price && <Text style={{ ...body, color: c.text }}>{copy('Price on the menu: {{price}}').replace('{{price}}', () => price)}</Text>}</>); })}
    {loading && <Hint>{copy('Loading…')}</Hint>}{more && !loading && <Quiet text={copy('Show more')} onPress={() => void search(true)} />}
    {found > 0 && <Hint>{copy('Menus come from the restaurants. Ask them about allergies, ingredients and prices before you order.')}</Hint>}
  </StepScreen>;
}
