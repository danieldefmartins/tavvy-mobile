/** One ride: what it is like, who can go on it, and what people say. Only facts we really have are shown. */
import React, { useEffect, useState } from 'react';
import { Image, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import RideReviews from '../components/RideReviews';
import { Heading, Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useCatalogCopy } from '../hooks/useCatalogCopy';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { categoryName } from '../lib/categoryName';
import { getCoverImageUrl, getThumbnailUrl } from '../lib/imageUtils';
import { supabase } from '../lib/supabaseClient';

const FIELDS = 'id,name,tavvy_subcategory,city,park_name,cover_image_url,photos,description,duration_minutes,min_height_inches,thrill_level,gets_wet,single_rider,child_swap,lightning_lane,indoor_outdoor,accessibility,age_recommendation,motion_sickness';
const THRILL: Record<string, string> = { mild: 'Gentle', moderate: 'Moderate', thrilling: 'Thrilling', extreme: 'Extreme' };
const AGES: Record<string, string> = { all_ages: 'All ages', '3+': 'Ages 3 and up', '4+': 'Ages 4 and up', '6+': 'Ages 6 and up', '8+': 'Ages 8 and up', '10+': 'Ages 10 and up', 'teens+': 'Teens and adults' };
const WET: Record<string, string> = { light_splash: 'You may get splashed', soaked: 'You will get soaked' };
const WHERE: Record<string, string> = { indoor: 'Inside', outdoor: 'Outside', both: 'Inside and outside' };
const SICK: Record<string, string> = { low: 'Low risk', mild: 'Low risk', medium: 'Some risk', moderate: 'Some risk', high: 'High risk', severe: 'High risk' };
const LINE: Record<string, string> = { individual_ll: 'You can pay to skip the regular line on this ride', multi_pass: 'Part of the Lightning Lane Multi Pass', virtual_queue: 'Uses a virtual line', standby_only: 'Regular line only' };
const ACCESS: Record<string, string> = { fully_accessible: 'Fully accessible', wheelchair_accessible: 'Wheelchair accessible', ecv_to_wheelchair: 'You need to move from a scooter to a wheelchair', must_transfer: 'You need to move out of your wheelchair to ride' };
const photosOf = (place: any): string[] => [...new Set<string>([place.cover_image_url, ...(Array.isArray(place.photos) ? place.photos : []).map((photo: any) => typeof photo === 'string' ? photo : photo?.url || photo?.photo_url)].filter((url: any) => typeof url === 'string' && /^https?:\/\//.test(url)))].slice(0, 8);

export default function RideDetailsScreen() {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), word = useCatalogCopy(), c = useStepColors(), params = useRoute<any>().params as { rideId?: string; rideName?: string; parkName?: string } | undefined, id = params?.rideId;
  const [ride, setRide] = useState<any>(null), [state, setState] = useState<'loading' | 'ready' | 'error'>('loading'), [retry, setRetry] = useState(0), [picked, setPicked] = useState('');
  useEffect(() => {
    let active = true; setRide(null); setPicked(''); setState('loading'); if (!id) { setState('ready'); return; }
    void (async () => { try { const { data, error } = await supabase.from('places').select(FIELDS).eq('id', id).maybeSingle(); if (error) throw error; if (active) { setRide(data); setState('ready'); } } catch { if (active) setState('error'); } })();
    return () => { active = false; };
  }, [id, retry]);
  const back = () => navigation.goBack();
  if (state !== 'ready') return <StepScreen step={0} of={0} onBack={back}>{!!params?.rideName && <Title kicker={params.parkName}>{params.rideName}</Title>}{state === 'loading' ? <Hint>{copy('Loading…')}</Hint> : <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => setRetry(value => value + 1)} /></>}</StepScreen>;
  if (!ride) return <StepScreen step={0} of={0} onBack={back}><Title>{copy('This ride is no longer listed')}</Title><Main text={copy('See other rides')} onPress={() => navigation.navigate('RidesBrowse')} /></StepScreen>;
  const photos = photosOf(ride), inches = Number(ride.min_height_inches) || 0, minutes = Number(ride.duration_minutes) || 0, sick = ride.motion_sickness && ride.motion_sickness !== 'none' ? String(ride.motion_sickness) : '';
  const known = (words: Record<string, string>, value?: string | null) => value && words[value] ? copy(words[value]) : '';
  const facts = ([
    ['Kind of ride', ride.tavvy_subcategory ? word(categoryName(ride.tavvy_subcategory)) : ''],
    ['How thrilling', known(THRILL, ride.thrill_level) || categoryName(ride.thrill_level)],
    ['Height', inches ? copy('At least {{inches}} inches ({{cm}} cm)').replace('{{inches}}', String(inches)).replace('{{cm}}', String(Math.ceil(inches * 2.54))) : ''],
    ['Good for', known(AGES, ride.age_recommendation)],
    ['How long', minutes ? copy('About {{count}} minutes').replace('{{count}}', String(minutes)) : ''],
    ['Water', known(WET, ride.gets_wet)],
    ['Motion sickness', known(SICK, sick) || categoryName(sick)],
    ['Inside or outside', known(WHERE, ride.indoor_outdoor)],
    ['Waiting in line', [known(LINE, ride.lightning_lane), ride.single_rider ? copy('There is a line for people riding alone') : '', ride.child_swap ? copy('Parents can take turns while one stays with a child') : ''].filter(Boolean).join('\n')],
    ['Wheelchairs', known(ACCESS, ride.accessibility)],
  ] as const).filter(([, value]) => !!value);
  return <StepScreen step={0} of={0} onBack={back}>
    {!!photos.length && <Image source={{ uri: getCoverImageUrl(picked || photos[0]) }} style={{ width: '100%', height: 230, borderRadius: 22, marginBottom: photos.length > 1 ? 10 : 20 }} />}
    {photos.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }} contentContainerStyle={{ gap: 9 }}>{photos.map((url, n) => <TouchableOpacity key={url} accessibilityRole="button" accessibilityLabel={`${copy('Photo')} ${n + 1}`} accessibilityState={{ selected: url === (picked || photos[0]) }} onPress={() => setPicked(url)} style={{ borderRadius: 16, borderWidth: 2, borderColor: url === (picked || photos[0]) ? c.link : 'transparent' }}><Image source={{ uri: getThumbnailUrl(url) }} style={{ width: 76, height: 60, borderRadius: 14 }} /></TouchableOpacity>)}</ScrollView>}
    <Title kicker={ride.park_name || params?.parkName || ride.city || undefined}>{ride.name}</Title>
    {!!ride.description && <Text style={{ color: c.text, fontSize: 17, lineHeight: 26, marginBottom: 20 }}>{ride.description}</Text>}
    {!!facts.length && <View style={{ backgroundColor: c.panel, borderRadius: 20, padding: 18, gap: 14 }}>{facts.map(([label, value]) => <View key={label}><Text style={{ color: c.muted, fontSize: 15, lineHeight: 20 }}>{copy(label)}</Text><Text style={{ color: c.text, fontSize: 17, lineHeight: 24, marginTop: 2 }}>{value}</Text></View>)}</View>}
    <Heading>{copy('What people say')}</Heading>
    <RideReviews id={ride.id} subcategory={ride.tavvy_subcategory || undefined} />
    <Main text={copy('Tell people how it was')} onPress={() => navigation.navigate('AddReview', { placeId: ride.id, placeName: ride.name, primaryCategory: 'attraction', subcategory: ride.tavvy_subcategory || undefined })} />
  </StepScreen>;
}
