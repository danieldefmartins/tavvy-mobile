/** A place: what people say first, then where it is, photos and the menu. Mirrors the website's place page. */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, DeviceEventEmitter, Dimensions, Image, Linking, Modal, Platform, ScrollView, Share, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import MapLibreGL from '@maplibre/maplibre-react-native';
import { CONTENT_SAFETY_CHANGED } from '../components/ContentSafetyActions';
import CruiseVenueInfo from '../components/cruises/CruiseVenueInfo';
import OnTheGoStatus from '../components/OnTheGoStatus';
import PlaceReviewGrid from '../components/PlaceReviewGrid';
import PlaceReviewHistory, { ReviewCard } from '../components/PlaceReviewHistory';
import { withScreenErrorBoundary } from '../components/ScreenErrorBoundary';
import { Chip, Chips, Heading, Hint, Main, Note, Quiet, useStepColors } from '../components/steps/StepScreen';
import StoryActionRing from '../components/StoryActionRing';
import { StoryViewer } from '../components/StoryViewer';
import { useAuth } from '../contexts/AuthContext';
import { useReviewWord } from '../hooks/useCatalogCopy';
import { useAddFavorite, useIsFavorite, useRemoveAllFavoritesForPlace } from '../hooks/useFavorite';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import i18n from '../i18n';
import { categoryName } from '../lib/categoryName';
import { CruiseVenueContext, CruiseVenueReadError, CRUISE_VENUE_REVIEW_NOTICE, CRUISE_VENUE_STORY_NOTICE } from '../lib/cruises/venueContext';
import { placeHasMenu } from '../lib/dishListMenu';
import { dayWord, openWords, rangeWords } from '../lib/hoursWords';
import { isCanonicalPlaceId, lookupPlaceDetails } from '../lib/placeDetailsLookup';
import { PlaceEvidence, buildPlaceEvidence } from '../lib/placeEvidence';
import { fetchPlaceEvidence } from '../lib/placeEvidenceService';
import { openLineFrom, parseHours } from '../lib/placeHours';
import { resolvePhotoPlace } from '../lib/placePhotoUpload';
import { categoryImageForPlace, realPlacePhotos } from '../lib/placePreviewImage';
import { buildPlaceReviewSummary } from '../lib/placeReviewSummary';
import { normalizePlaceShareId, placeShareUrl } from '../lib/placeShare';
import { placeTimeZone } from '../lib/placeTimeZone';
import { fetchRecentReviews, RecentReview } from '../lib/reviews';
import { onReviewSaved } from '../lib/reviewUpdates';
import { getPlaceStories, PlaceStory } from '../lib/storyService';
import { supabase } from '../lib/supabaseClient';
import { getPlaceById } from '../lib/typesenseService';

interface PlacePhoto { id: string; url: string; caption?: string }
interface Place { id: string; sourceType?: string; cruiseVenue?: CruiseVenueContext | null; name: string; latitude: number; longitude: number; primaryCategory: string; subcategory?: string; coverImageUrl: string | null; addressLine1?: string; city?: string; state?: string; zipCode?: string; phone?: string; website?: string; opening_hours?: any }
type Icon = React.ComponentProps<typeof Ionicons>['name'];

function PlaceDetailsScreen({ route, navigation }: any) {
  const copy = useReleaseCopy(), said = useReviewWord(), c = useStepColors(), insets = useSafeAreaInsets(), locale = i18n.language || 'en', { user } = useAuth();
  const requestedPlaceId = route?.params?.placeId;
  const [place, setPlace] = useState<Place | null>(null), [placeRetry, setPlaceRetry] = useState(0), [loading, setLoading] = useState(true), [error, setError] = useState<string | null>(null);
  const placeId = place?.id || normalizePlaceShareId(requestedPlaceId) || '', canonicalPlaceId = isCanonicalPlaceId(place?.id) ? place.id : null;
  const showMobileStatus = isCanonicalPlaceId(route?.params?.mobileBusinessId) || /\b(on the go|food trucks?|mobile)\b/i.test((place?.primaryCategory || '').replace(/[_-]/g, ' '));
  const [photos, setPhotos] = useState<PlacePhoto[]>([]), [photosUnavailable, setPhotosUnavailable] = useState(false), [failedHeroPhotos, setFailedHeroPhotos] = useState<string[]>([]), [heroIndex, setHeroIndex] = useState(0), [heroWidth, setHeroWidth] = useState(Dimensions.get('window').width);
  const [hasActiveMenu, setHasActiveMenu] = useState(false), [confirmedLinks, setConfirmedLinks] = useState<{ label: string; url: string }[]>([]), [ecardSlug, setEcardSlug] = useState<string | null>(null);
  const [tab, setTab] = useState<'overview' | 'reviews' | 'media'>('overview'), [reviewPeriod, setReviewPeriod] = useState<'recent' | 'all'>('recent'), [withNotes, setWithNotes] = useState(false), [sortOldest, setSortOldest] = useState(false), [selectedTopic, setSelectedTopic] = useState<string | null>(null), [historyOpen, setHistoryOpen] = useState(false);
  const [recentReviews, setRecentReviews] = useState<RecentReview[]>([]), [reviewsUnavailable, setReviewsUnavailable] = useState(false), [evidence, setEvidence] = useState<PlaceEvidence | null>(null);
  const [stories, setStories] = useState<PlaceStory[]>([]), [showStoryViewer, setShowStoryViewer] = useState(false), [showNavModal, setShowNavModal] = useState(false), [navDestination, setNavDestination] = useState<{ lat: number; lng: number; name: string } | null>(null);
  const [safetyVersion, setSafetyVersion] = useState(0), [reviewVersion, setReviewVersion] = useState(0);
  useEffect(() => { setSelectedTopic(null); }, [placeId]);
  useEffect(() => { const sub = DeviceEventEmitter.addListener(CONTENT_SAFETY_CHANGED, () => setSafetyVersion(value => value + 1)); return () => sub.remove(); }, []);
  // Reload the numbers after a review is saved, and when someone comes back to this place.
  useEffect(() => onReviewSaved(() => setReviewVersion(value => value + 1)), []);
  useEffect(() => { let first = true; return navigation.addListener('focus', () => { if (first) { first = false; return; } setReviewVersion(value => value + 1); }); }, [navigation]);
  // Only older reviews? Start on All time instead of showing an empty list.
  useEffect(() => { const dated = recentReviews.filter(review => review.createdAt); if (dated.length && !dated.some(review => Date.parse(review.createdAt!) >= Date.now() - 180 * 86400000)) setReviewPeriod('all'); }, [recentReviews.length, placeId]);
  useEffect(() => {
    if (!canonicalPlaceId) { setHasActiveMenu(false); return; }
    let cancelled = false;
    placeHasMenu(supabase, canonicalPlaceId).then(has => { if (!cancelled) setHasActiveMenu(has); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [canonicalPlaceId]);
  useEffect(()=>{let active=true;setConfirmedLinks([]);setEcardSlug(null);if(!canonicalPlaceId)return;const placeId=canonicalPlaceId;
    supabase.from('places').select('hours,phone,website').eq('id',placeId).maybeSingle().then(({data})=>{if(active&&data)setPlace(current=>current?{...current,opening_hours:data.hours,phone:data.phone,website:data.website}:current)});
    supabase.from('place_external_profiles').select('provider,external_url').eq('place_id',placeId).then(({data})=>{if(!active)return;const providers:Record<string,{label:string;hosts:string[]}>= {instagram:{label:'Instagram',hosts:['instagram.com']},facebook:{label:'Facebook',hosts:['facebook.com']},tiktok:{label:'TikTok',hosts:['tiktok.com']},youtube:{label:'YouTube',hosts:['youtube.com','youtu.be']},doordash:{label:'DoorDash',hosts:['doordash.com']},ubereats:{label:'Uber Eats',hosts:['ubereats.com']},grubhub:{label:'Grubhub',hosts:['grubhub.com']},opentable:{label:'Reservations · OpenTable',hosts:['opentable.com']},resy:{label:'Reservations · Resy',hosts:['resy.com']}};setConfirmedLinks((data||[]).flatMap(row=>{const spec=providers[String(row.provider).replace(/_/g,'')];if(!spec)return[];try{const url=new URL(row.external_url);return url.protocol==='https:'&&!url.username&&!url.password&&spec.hosts.some(h=>url.hostname===h||url.hostname.endsWith('.'+h))?[{label:spec.label,url:url.toString()}]:[]}catch{return[]}}))});
    supabase.from('digital_cards').select('slug').eq('place_id',placeId).eq('is_published',true).limit(1).maybeSingle().then(({data})=>{if(active)setEcardSlug(data?.slug||null)});
    return()=>{active=false};
  },[canonicalPlaceId]);
  const {data:canonicalSaved}=useIsFavorite(canonicalPlaceId||'');
  const externalSaveId=/^fsq:[0-9a-f]{24}$/i.test(placeId)?placeId.toLowerCase():null;
  const [externalSaved,setExternalSaved]=useState(false);
  useEffect(()=>{if(!user||!externalSaveId){setExternalSaved(false);return;}let active=true;supabase.from('saved_external_places').select('id').eq('user_id',user.id).eq('external_id',externalSaveId).limit(1).maybeSingle().then(({data})=>{if(active)setExternalSaved(!!data)});return()=>{active=false};},[user?.id,externalSaveId]);
  const saved=!!canonicalSaved||externalSaved;
  const addFavorite=useAddFavorite();
  const removeFavorite=useRemoveAllFavoritesForPlace();
  const savePlace=async()=>{if(!user){navigation.navigate('Login',{returnTo:'PlaceDetails',returnParams:{placeId}});return;}try{if(externalSaveId&&!canonicalPlaceId){if(externalSaved){const {error}=await supabase.from('saved_external_places').delete().eq('user_id',user.id).eq('external_id',externalSaveId);if(error)throw error;setExternalSaved(false);}else{const {error}=await supabase.from('saved_external_places').insert({user_id:user.id,external_id:externalSaveId,place_name:String(place?.name||'Place').slice(0,200),category:String(place?.primaryCategory||'Place').slice(0,120),city:place?.city||null,region:place?.state||null});if(error&&error.code!=='23505')throw error;setExternalSaved(true);}return;}const resolved=canonicalPlaceId||await resolvePhotoPlace(placeId);if(saved){await removeFavorite.mutateAsync(resolved);if(externalSaveId){const {error}=await supabase.from('saved_external_places').delete().eq('user_id',user.id).eq('external_id',externalSaveId);if(error)throw error;setExternalSaved(false);}}else await addFavorite.mutateAsync({placeId:resolved});if(resolved!==placeId)setPlace(current=>current?{...current,id:resolved}:current);}catch{Alert.alert(copy('That did not save. Check your internet and try again.'))}};
  const goBackFromPlace=()=>{if(navigation.canGoBack())navigation.goBack();else navigation.getParent()?.navigate('Home');};

  // Creating a canonical provider record is reserved for an explicit signed-in action.
  const openCanonicalPlaceAction = async (screen: 'StoryUpload' | 'ClaimBusiness') => {
    if (!place || place.cruiseVenue) return;
    if (!user) { navigation.navigate('Login', { returnTo: 'PlaceDetails', returnParams: { placeId } }); return; }
    try {
      const resolved = canonicalPlaceId || await resolvePhotoPlace(placeId);
      if (resolved !== placeId) setPlace(current => current ? { ...current, id: resolved } : current);
      navigation.navigate(screen, { placeId: resolved, placeName: place.name });
    } catch { Alert.alert(copy('We could not open that.')); }
  };

  // Resolve canonical and provider IDs without creating records or fabricating data.
  useEffect(() => {
    let active = true;
    setPlace(null); setError(null); setLoading(true); setPhotos([]); setFailedHeroPhotos([]);
    setRecentReviews([]); setEvidence(null); setStories([]); setReviewsUnavailable(false);
    const fetchPlaceData = async () => {
      try {
        const placeData = await lookupPlaceDetails(requestedPlaceId, supabase, getPlaceById);
        if (!active) return;
        if (!placeData) { setError('Place not found.'); setLoading(false); return; }
          // Map database fields to Place interface
        const mappedPlace: Place = {
          id: placeData.id,
          sourceType: placeData.source_type,
          cruiseVenue: placeData.cruiseVenue,
          name: placeData.name,
          latitude: placeData.latitude,
          longitude: placeData.longitude,
          primaryCategory: placeData.tavvy_category || placeData.primary_category || 'Place',
          subcategory: placeData.tavvy_subcategory || placeData.subcategory || undefined,
          coverImageUrl: placeData.cover_image_url,
          addressLine1: placeData.address_line_1,
          city: placeData.city,
          state: placeData.state,
          zipCode: placeData.zip_code,
          phone: placeData.phone,
          website: placeData.website,
          opening_hours: placeData.hours || placeData.opening_hours,
        };

        setPlace(mappedPlace);

        if (!isCanonicalPlaceId(placeData.id)) setEvidence(buildPlaceEvidence([], { category: mappedPlace.primaryCategory, subcategory: mappedPlace.subcategory }));
        if (isCanonicalPlaceId(placeData.id)) {
          const resolvedId = placeData.id;
          const { data: media, error: mediaError } = await supabase.rpc('get_place_photo_safety_v1',{p_place_id:resolvedId});
          if (!active) return;
          setPhotos(!mediaError && Array.isArray(media?.photos) ? media.photos : []);
          setPhotosUnavailable(!!mediaError || !Array.isArray(media?.photos));
          setPlace(current=>current?{...current,coverImageUrl:!mediaError ? media?.cover || null : null}:current);
          try {
            const recent = await fetchRecentReviews(resolvedId, 10);
            if (!active) return;
            setRecentReviews(recent); setReviewsUnavailable(false);
          } catch { if (active) { setRecentReviews([]); setReviewsUnavailable(true); } }
        }
        if (active) setLoading(false);
      } catch (err: any) {
        if (!active) return;
        setError(err instanceof CruiseVenueReadError ? err.message : 'We could not load this. Check your internet and try again.');
        setLoading(false);
      }
    };

    fetchPlaceData();
    return () => { active = false; };
  }, [requestedPlaceId, safetyVersion, user?.id, placeRetry]);

  useEffect(() => {
    if (!canonicalPlaceId || !place?.primaryCategory) return;
    let active = true;
    fetchPlaceEvidence(canonicalPlaceId, { category: place.primaryCategory, subcategory: place.subcategory })
      .then(value => { if (active) setEvidence(value); })
      .catch(() => { if (active) setEvidence(null); });
    return () => { active = false; };
  }, [canonicalPlaceId, place?.primaryCategory, place?.subcategory, reviewVersion, safetyVersion]);

  // The first load already fetched these; only a later change needs them again.
  useEffect(() => {
    if (!reviewVersion || !canonicalPlaceId) return;
    let active = true;
    fetchRecentReviews(canonicalPlaceId, 10).then(value => { if (active) { setRecentReviews(value); setReviewsUnavailable(false); } }).catch(() => { /* Keep what is on screen. */ });
    return () => { active = false; };
  }, [reviewVersion, canonicalPlaceId]);

  // UUID-backed content exists only once a provider place has a canonical record.
  useEffect(() => {
    let active = true;
    setStories([]);
    if (!canonicalPlaceId) return;
    getPlaceStories(canonicalPlaceId)
      .then(rows => { if (active) setStories(rows); })
      .catch(() => { /* Keep the empty public state on unavailable optional media. */ });
    return () => { active = false; };
  }, [canonicalPlaceId, safetyVersion, user?.id]);

  const handleNavigate = (lat: number, lng: number, name: string) => {
    if (place?.cruiseVenue || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
    setNavDestination({ lat, lng, name });
    setShowNavModal(true);
  };
  const back = <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Back')} onPress={goBackFromPlace} style={{ position: 'absolute', top: insets.top + 8, left: 16, width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="chevron-back" size={22} color="#17013a" /></TouchableOpacity>;
  if (loading) return <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator size="large" color={c.accent} accessibilityLabel={copy('Loading…')} />{back}</View>;
  if (error || !place) return <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: 24 }}><Note>{copy(error || 'Place not found.')}</Note><Main text={copy('Try again')} onPress={() => setPlaceRetry(value => value + 1)} />{back}</View>;

  const open = (url: string) => void Linking.openURL(url).catch(() => Alert.alert(copy('We could not open that.')));
  const cruiseVenue = place.cruiseVenue, reviewDisabled = !!cruiseVenue && !cruiseVenue.accepts_reviews;
  const openParentShip = () => {
    if (!cruiseVenue) return;
    const state = navigation.getState();
    const previous = state.routes[state.index - 1];
    if (previous?.name === 'UniverseDetail' && previous.params?.universeId === cruiseVenue.universe_id) navigation.goBack();
    else navigation.navigate('UniverseDetail', {universeId:cruiseVenue.universe_id});
  };
  const fullAddress = [place.addressLine1, place.city, place.state, place.zipCode].filter(Boolean).join(', '), onMap = Number.isFinite(place.latitude) && Number.isFinite(place.longitude);
  const directions = () => onMap ? handleNavigate(place.latitude, place.longitude, place.name) : open(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(fullAddress)}`);
  const openMapsApp = (app: 'apple' | 'google' | 'waze') => { if (!navDestination) return; const { lat, lng, name } = navDestination; setShowNavModal(false); open(app === 'apple' ? `maps://?daddr=${lat},${lng}&dirflg=d&q=${encodeURIComponent(name)}` : app === 'google' ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}` : `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`); };
  const share = async () => { const url = placeShareUrl(place.id); try { await Share.share({ message: `${place.name}\n${url}`, title: place.name, url }); } catch { /* Closing the share sheet is not a failure. */ } };
  const openMenu = () => navigation.navigate('MenuGallery', { placeId: place.id, placeName: place.name });
  const kind = said(categoryName(place.primaryCategory)), detail = said(categoryName(place.subcategory)), menuWord = copy(/hotel/i.test(place.primaryCategory) ? 'Rooms' : 'Menu');
  const hours = parseHours(place.opening_hours), hourRows = Object.keys(hours.byDow).length ? hours.hoursList : [], openLine = openLineFrom(hours.byDow, placeTimeZone(place.latitude, place.longitude));
  const summary = buildPlaceReviewSummary(evidence, { category: place.primaryCategory, subcategory: place.subcategory }), paymentFacts = (summary.practical || []).filter(item => /cash|card|pay/i.test(item.label));
  const heroPlace = { id: place.id, category: place.primaryCategory, subcategory: place.subcategory, cover_image_url: place.coverImageUrl, photos }, real = realPlacePhotos(heroPlace).filter(url => !failedHeroPhotos.includes(url)).slice(0, 6), heroPhotos = real.length ? real : ['https://tavvy.com' + categoryImageForPlace(heroPlace)], heroCurrent = Math.min(heroIndex, heroPhotos.length - 1);
  const openReviews = (topic?: string | null) => { setSelectedTopic(topic ?? null); if (topic) setReviewPeriod('all'); setTab('reviews'); };
  const dated = recentReviews.some(review => !!review.createdAt), cutoff = Date.now() - 180 * 86400000;
  const shown = recentReviews.filter(review => (!selectedTopic || review.signals.some(signal => signal.label === selectedTopic)) && (!withNotes || !!review.text) && (reviewPeriod === 'all' || !review.createdAt || Date.parse(review.createdAt) >= cutoff)).sort((a, b) => !a.createdAt || !b.createdAt ? 0 : (sortOldest ? 1 : -1) * (Date.parse(a.createdAt) - Date.parse(b.createdAt)));
  const action = (label: string, icon: Icon, press: () => void, on = false, ring = false) => { const circle = <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: c.panel, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={23} color={on ? '#E24A72' : c.text} /></View>; return <TouchableOpacity key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={press} style={{ minWidth: 66, alignItems: 'center', gap: 7 }}>{ring ? <StoryActionRing background={c.bg}>{circle}</StoryActionRing> : circle}<Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>{copy(label)}</Text></TouchableOpacity>; };
  const card = { backgroundColor: c.panel, borderRadius: 18, padding: 16, marginBottom: 12 }, line = { color: c.text, fontSize: 17, lineHeight: 24 };
  return <View style={{ flex: 1, backgroundColor: c.bg }}>
    <ScrollView showsVerticalScrollIndicator={false}>
      <View style={{ height: 330, backgroundColor: '#17013a' }} onLayout={event => setHeroWidth(Math.round(event.nativeEvent.layout.width) || heroWidth)}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onMomentumScrollEnd={event => setHeroIndex(Math.round(event.nativeEvent.contentOffset.x / heroWidth))}>{heroPhotos.map((uri, i) => <Image key={uri + i} source={{ uri }} resizeMode="cover" style={{ width: heroWidth, height: 330 }} accessibilityLabel={real.length ? `${place.name} ${i + 1}` : copy('Category illustration')} onError={() => { if (real.length) setFailedHeroPhotos(list => [...list, uri]); }} />)}</ScrollView>
        <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,.18)', 'transparent', 'rgba(0,0,0,.82)']} locations={[0, 0.4, 1]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
        {!real.length && <Text style={{ position: 'absolute', top: insets.top + 16, right: 16, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, overflow: 'hidden', backgroundColor: 'rgba(0,0,0,.6)', color: '#fff', fontSize: 13 }}>{copy('Category illustration')}</Text>}
        <View pointerEvents="none" style={{ position: 'absolute', left: 20, right: 20, bottom: 20 }}>{!!kind && <Text style={{ alignSelf: 'flex-start', overflow: 'hidden', borderRadius: 14, paddingHorizontal: 11, paddingVertical: 4, marginBottom: 8, backgroundColor: 'rgba(255,255,255,.24)', color: '#fff', fontSize: 14, fontWeight: '600' }}>{kind}</Text>}<Text accessibilityRole="header" style={{ color: '#fff', fontSize: 30, lineHeight: 35, fontWeight: '800', letterSpacing: -0.6 }}>{place.name}</Text><Text style={{ color: '#fff', fontSize: 16, lineHeight: 22, marginTop: 2 }}>{[detail !== kind && detail, [place.city, place.state].filter(Boolean).join(', '), !!openLine && openWords(openLine, copy, locale)].filter(Boolean).join(' · ')}</Text></View>
        {heroPhotos.length > 1 && <Text accessibilityLiveRegion="polite" style={{ position: 'absolute', right: 16, top: insets.top + 16, overflow: 'hidden', borderRadius: 13, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: 'rgba(0,0,0,.55)', color: '#fff', fontSize: 14, fontWeight: '600' }}>{heroCurrent + 1} / {heroPhotos.length}</Text>}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 14, gap: 10 }} accessibilityLabel={copy('Place actions')}>
        {!!place.phone && action('Call', 'call-outline', () => open(`tel:${place.phone}`))}
        {!cruiseVenue && (!!fullAddress || onMap) && action('Directions', 'navigate-outline', directions)}
        {hasActiveMenu && action(/hotel/i.test(place.primaryCategory) ? 'Rooms' : 'Menu', 'restaurant-outline', openMenu)}
        {!!place.website && action('Website', 'globe-outline', () => open(/^https?:/i.test(place.website!) ? place.website! : `https://${place.website}`))}
        {stories.length > 0 && action('Stories', 'albums-outline', () => setShowStoryViewer(true), false, true)}
        {!!ecardSlug && action('eCard', 'card-outline', () => open(`https://tavvy.com/${encodeURIComponent(ecardSlug)}`))}
        {action('Share', 'share-outline', () => void share())}
        {action(saved ? 'Saved' : 'Save', saved ? 'heart' : 'heart-outline', () => void savePlace(), saved)}
      </ScrollView>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', marginHorizontal: 16, padding: 4, borderRadius: 16, backgroundColor: c.panel }}>{([['overview', 'Overview'], ['reviews', 'Reviews'], ['media', 'Photos']] as const).map(([key, label]) => <TouchableOpacity key={key} accessibilityRole="tab" accessibilityState={{ selected: tab === key }} onPress={() => setTab(key)} style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === key ? c.accent : 'transparent' }}><Text numberOfLines={1} adjustsFontSizeToFit style={{ color: tab === key ? '#fff' : c.text, fontSize: 16, fontWeight: '600' }}>{copy(label)}</Text></TouchableOpacity>)}</View>
      <View style={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 30 }}>
        {tab === 'overview' && <>
          <PlaceReviewGrid mode="answer" summary={summary} onOpen={(_section, topic) => openReviews(topic.label)} action={<TouchableOpacity accessibilityRole="button" onPress={() => openReviews()} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: c.link, fontSize: 16, fontWeight: '700' }}>{copy('See all reviews')}</Text></TouchableOpacity>} />
          {paymentFacts.length > 0 && <View style={{ marginTop: 14 }}><Heading>{copy('Good to know')}</Heading><Text style={line}>{paymentFacts.map(item => said(item.label)).join(', ')}</Text></View>}
          <View style={{ height: 16 }} />
          {cruiseVenue && <CruiseVenueInfo context={cruiseVenue} onShip={openParentShip} />}
          {!!cruiseVenue?.description && <Text style={[line, { marginVertical: 12 }]}>{cruiseVenue.description}</Text>}
          {!cruiseVenue && !!canonicalPlaceId && showMobileStatus && <OnTheGoStatus canonicalPlaceId={canonicalPlaceId} />}
          {((!cruiseVenue && !!fullAddress) || hourRows.length > 0) && <><Heading>{copy('Where and when')}</Heading><View style={card}>
            {!cruiseVenue && !!fullAddress && <TouchableOpacity accessibilityRole="button" onPress={directions} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}><Ionicons name="location-outline" size={22} color={c.muted} /><Text style={[line, { flex: 1 }]}>{fullAddress}</Text><Text style={{ color: c.link, fontSize: 16, fontWeight: '700' }}>{copy('Directions')}</Text></TouchableOpacity>}
            {hourRows.length > 0 && <View style={{ marginTop: fullAddress && !cruiseVenue ? 12 : 0 }}>{!!openLine && <Text style={[line, { fontWeight: '700', marginBottom: 6 }]}>{openWords(openLine, copy, locale)}</Text>}{hourRows.map(row => <View key={row.day} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 5 }}><Text style={{ color: c.text, fontSize: 16 }}>{dayWord(row.day, locale)}</Text><Text style={{ color: c.muted, fontSize: 16, flexShrink: 1, textAlign: 'right' }}>{rangeWords(row.range, copy, locale)}</Text></View>)}</View>}
          </View></>}
          {confirmedLinks.length > 0 && <Chips>{confirmedLinks.map(link => <Chip key={link.label} text={link.label} onPress={() => open(link.url)} />)}</Chips>}
          {!cruiseVenue && <Quiet text={copy('Is this your place?')} onPress={() => void openCanonicalPlaceAction('ClaimBusiness')} />}
        </>}
        {tab === 'reviews' && <>
          <PlaceReviewGrid mode="full" summary={summary} selectedTopic={selectedTopic} onSelect={(_section, topic) => { setSelectedTopic(selectedTopic === topic.label ? null : topic.label); setReviewPeriod('all'); }} />
          {recentReviews.length > 0 && <><View style={{ height: 20 }} /><Heading>{copy('Recent reviews')}</Heading><Chips>
            {!!selectedTopic && <Chip on text={`${said(selectedTopic)} ×`} onPress={() => setSelectedTopic(null)} />}
            {dated && <Chip on={reviewPeriod === 'recent'} text={copy('Last 6 months')} onPress={() => setReviewPeriod('recent')} />}
            {dated && <Chip on={reviewPeriod === 'all'} text={copy('All time')} onPress={() => setReviewPeriod('all')} />}
            <Chip on={withNotes} text={copy('With comments')} onPress={() => setWithNotes(value => !value)} />
            {dated && <Chip text={copy(sortOldest ? 'Oldest first' : 'Newest first')} onPress={() => setSortOldest(value => !value)} />}
          </Chips><View style={{ height: 12 }} />{!shown.length && <Note>{copy('Nothing matches that. Try another word.')}</Note>}{shown.map(review => <ReviewCard key={review.reviewId} review={review} />)}<Quiet text={copy('See all reviews')} onPress={() => setHistoryOpen(true)} /></>}
          {!recentReviews.length && <View style={{ marginTop: 14 }}><Note>{copy(reviewsUnavailable ? 'We could not load this. Check your internet and try again.' : 'No reviews yet. Yours can be the first.')}</Note></View>}
        </>}
        {tab === 'media' && <>
          {photosUnavailable && <Note>{copy('We could not load this. Check your internet and try again.')}</Note>}
          {!photosUnavailable && !photos.length && !stories.length && <Hint>{copy('No photos yet. Been here? Show people what it looks like.')}</Hint>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{photos.slice(0, 6).map((photo, i) => <TouchableOpacity key={photo.id} accessibilityRole="imagebutton" accessibilityLabel={copy('View all photos')} onPress={() => navigation.navigate('PlacePhotos', { placeId: place.id, placeName: place.name, photos })} style={{ width: '48.5%', aspectRatio: 1.25, borderRadius: 16, overflow: 'hidden', backgroundColor: c.panel }}><Image source={{ uri: photo.url }} style={{ width: '100%', height: '100%' }} />{i === 5 && photos.length > 6 && <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#0008', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 24, fontWeight: '700' }}>+{photos.length - 6}</Text></View>}</TouchableOpacity>)}</View>
          {stories.length > 0 && <View style={{ marginTop: 18 }}><Heading>{copy('Stories')}</Heading><ScrollView horizontal showsHorizontalScrollIndicator={false}>{stories.slice(0, 8).map((story, i) => <TouchableOpacity key={story.id || i} accessibilityRole="button" onPress={() => setShowStoryViewer(true)} style={{ marginRight: 10, width: 138 }}><Image source={{ uri: story.thumbnail_url || story.media_url }} style={{ width: 138, height: 170, borderRadius: 16, backgroundColor: c.panel }} /><Text style={{ color: c.muted, fontSize: 14, marginTop: 6 }}>{copy(story.story_kind === 'owner_highlight' ? 'From the owner' : 'From a visitor')}</Text></TouchableOpacity>)}</ScrollView></View>}
          <View style={{ height: 14 }} />
          {cruiseVenue ? <Hint>{copy(CRUISE_VENUE_STORY_NOTICE)}</Hint> : <><Main text={copy('Add a photo')} onPress={() => navigation.navigate('AddPhoto', { placeId: place.id, placeName: place.name })} /><Quiet text={copy('Add a story')} onPress={() => void openCanonicalPlaceAction('StoryUpload')} /></>}
        </>}
      </View>
    </ScrollView>
    {back}
    <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(12, insets.bottom), backgroundColor: c.bg }}>
      {hasActiveMenu && <TouchableOpacity accessibilityRole="button" onPress={openMenu} style={{ flex: 1, minHeight: 54, borderRadius: 17, backgroundColor: c.panel, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.text, fontSize: 17, fontWeight: '700' }}>{menuWord}</Text></TouchableOpacity>}
      <TouchableOpacity accessibilityRole="button" disabled={reviewDisabled} accessibilityState={{ disabled: reviewDisabled }} onPress={() => { if (!reviewDisabled) navigation.navigate('AddReview', { placeId: place.id, placeName: place.name, primaryCategory: place.primaryCategory, subcategory: place.subcategory }); }} style={{ flex: 2, minHeight: 54, borderRadius: 17, paddingHorizontal: 12, backgroundColor: reviewDisabled ? c.panel : c.accent, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: reviewDisabled ? c.muted : '#fff', fontSize: reviewDisabled ? 15 : 17, fontWeight: '700', textAlign: 'center' }}>{copy(reviewDisabled ? CRUISE_VENUE_REVIEW_NOTICE : 'Add a review')}</Text></TouchableOpacity>
    </View>
    <Modal visible={showNavModal && !cruiseVenue} statusBarTranslucent navigationBarTranslucent transparent animationType="slide" onRequestClose={() => setShowNavModal(false)}><TouchableOpacity accessibilityLabel={copy('Close')} activeOpacity={1} onPress={() => setShowNavModal(false)} style={{ flex: 1, backgroundColor: '#0007', justifyContent: 'flex-end' }}><View style={{ backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: Math.max(20, insets.bottom + 8) }}>
      {onMap && showNavModal && <View pointerEvents="none" style={{ height: 170, borderRadius: 20, overflow: 'hidden', marginBottom: 14 }}>{React.createElement(MapLibreGL.MapView as any, { style: { flex: 1 }, mapStyle: 'https://tiles.openfreemap.org/styles/liberty', logoEnabled: false, attributionEnabled: false }, [React.createElement(MapLibreGL.Camera as any, { key: 'camera', zoomLevel: 15, centerCoordinate: [place.longitude, place.latitude] }), React.createElement(MapLibreGL.PointAnnotation as any, { key: 'marker', id: 'place', coordinate: [place.longitude, place.latitude] }, <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="location" size={22} color="#fff" /></View>)])}</View>}
      <Text style={[line, { fontWeight: '700', marginBottom: 12 }]}>{fullAddress || place.name}</Text>
      {([['apple', 'Apple Maps', 'map'], ['google', 'Google Maps', 'logo-google'], ['waze', 'Waze', 'car']] as const).filter(([app]) => app !== 'apple' || Platform.OS === 'ios').map(([app, label, icon]) => <TouchableOpacity key={app} accessibilityRole="button" onPress={() => openMapsApp(app)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, borderRadius: 16, backgroundColor: c.panel, paddingHorizontal: 16, marginBottom: 8 }}><Ionicons name={icon} size={22} color={c.link} /><Text style={[line, { fontWeight: '600' }]}>{label}</Text></TouchableOpacity>)}
    </View></TouchableOpacity></Modal>
    <PlaceReviewHistory visible={historyOpen} placeId={canonicalPlaceId || ''} placeName={place.name} version={safetyVersion + reviewVersion} onClose={() => setHistoryOpen(false)} onSignIn={() => { setHistoryOpen(false); navigation.navigate('Login', { returnTo: 'PlaceDetails', returnParams: { placeId } }); }} />
    <StoryViewer visible={showStoryViewer} stories={stories} placeName={place.name} placeImage={place.coverImageUrl || undefined} currentUserId={user?.id} onClose={() => setShowStoryViewer(false)} />
  </View>;
}
export default withScreenErrorBoundary(PlaceDetailsScreen, 'PlaceDetailsScreen');
