/** Theme park rides and shows: search by ride or by park, or pick a kind. */
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import PlaceRow from '../components/PlaceRow';
import { Chip, Field, Heading, Hint, Main, Note, Quiet, StepScreen, Title } from '../components/steps/StepScreen';
import { useCatalogCopy } from '../hooks/useCatalogCopy';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { categoryName } from '../lib/categoryName';
import { getThumbnailUrl } from '../lib/imageUtils';
import { orderRides, RIDE_TYPES } from '../lib/rides';
import { supabase } from '../lib/supabaseClient';

type Ride = { id: string; name: string; subcategory?: string; park: string; cover_image_url?: string };
const toRide = (place: any, park = ''): Ride => ({ id: place.id, name: place.name, subcategory: place.tavvy_subcategory, park: place.park_name || park || place.city || '', cover_image_url: place.cover_image_url });
const rideQuery = (types: string[]) => supabase.from('places').select('id,name,tavvy_subcategory,city,cover_image_url,park_name').eq('tavvy_category', 'attraction').in('tavvy_subcategory', types);
async function findRides(text: string, kind: string): Promise<{ rides: Ride[]; park: string }> {
  const types = kind ? [kind] : RIDE_TYPES, like = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
  if (text) {
    const parks = await supabase.from('atlas_universes').select('id, name').ilike('name', like).limit(1); if (parks.error) throw parks.error;
    const park = parks.data?.[0];
    if (park) {
      const links = await supabase.from('atlas_universe_places').select('place_id').eq('universe_id', park.id).limit(200); if (links.error) throw links.error;
      const ids = (links.data || []).map((link: any) => link.place_id);
      if (ids.length) { const { data, error } = await rideQuery(types).in('id', ids).order('name'); if (error) throw error; if (data?.length) return { rides: data.map((place: any) => toRide(place, park.name)), park: park.name }; }
    }
  }
  const { data, error } = await (text ? rideQuery(types).ilike('name', like) : rideQuery(types)).order('name').limit(1000); if (error) throw error;
  return { rides: (data || []).map((place: any) => toRide(place)), park: '' };
}

export default function RidesBrowseScreen({ navigation }: { navigation: any }) {
  const copy = useReleaseCopy(), word = useCatalogCopy();
  const [typed, setTyped] = useState(''), [text, setText] = useState(''), [kind, setKind] = useState(''), [found, setFound] = useState<{ rides: Ride[]; park: string } | null>(null), [failed, setFailed] = useState(false), [retry, setRetry] = useState(0), [shown, setShown] = useState(20);
  useEffect(() => { const next = typed.trim(), timer = setTimeout(() => setText(next.length > 1 ? next : ''), 300); return () => clearTimeout(timer); }, [typed]);
  useEffect(() => {
    let active = true; setFound(null); setFailed(false); setShown(20);
    findRides(text, kind).then(result => { if (active) setFound(result); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [text, kind, retry]);
  const rides = useMemo(() => orderRides(found?.rides || []), [found]);
  return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}>
    <Title>{copy('Theme park rides')}</Title>
    <Field accessibilityLabel={copy('Ride or park name')} placeholder={copy('Ride or park name')} value={typed} onChangeText={setTyped} returnKeyType="search" autoCorrect={false} />
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -20, flexGrow: 0 }} contentContainerStyle={{ gap: 9, paddingHorizontal: 20 }}>{RIDE_TYPES.map(id => <Chip key={id} text={word(categoryName(id))} on={kind === id} onPress={() => setKind(kind === id ? '' : id)} />)}</ScrollView>
    {!!found?.park && <Heading>{copy('Rides at {{park}}').replace('{{park}}', found.park)}</Heading>}<View style={{ height: found?.park ? 2 : 18 }} />
    {failed ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => setRetry(value => value + 1)} /></>
      : !found ? <Hint>{copy('Loading…')}</Hint>
      : !rides.length ? (text || kind ? <><Note>{copy('Nothing matches that. Try another word.')}</Note><Main text={copy('Show all rides')} onPress={() => { setTyped(''); setText(''); setKind(''); }} /></> : <Note>{copy('There are no rides here yet.')}</Note>)
      : <>{rides.slice(0, shown).map(ride => <PlaceRow key={ride.id} name={ride.name} photo={getThumbnailUrl(ride.cover_image_url)} line={[!kind && !!ride.subcategory && word(categoryName(ride.subcategory)), !found.park && ride.park].filter(Boolean).join(' · ')} onPress={() => navigation.navigate('RideDetails', { rideId: ride.id, rideName: ride.name, parkName: ride.park })} />)}
        {rides.length > shown && <Quiet text={copy('Show more')} onPress={() => setShown(shown + 20)} />}</>}
  </StepScreen>;
}
