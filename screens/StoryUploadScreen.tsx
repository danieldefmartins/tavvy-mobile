/** Share a story: pick the photo or video, pick the place if we do not know it, say something if you like, post. Same as the website. */
import React, { useEffect, useRef, useState } from 'react';
import { Image, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { CameraType, CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import * as FileSystem from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { ResizeMode, Video } from 'expo-av';
import { Done, Field, Heading, Hint, Main, Note, Quiet, Row, StepScreen, Title, Toggle, useStepColors } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { findPlacesAtAddress } from '../lib/addPlaceFlow';
import { getStoryPublishAccess, hasStoryOwnerAccess, publishUploadedStory, StoryKind, StoryPublishError, storyMediaDetails } from '../lib/storyPublishing';
import { canUserCreateStory, getCurrentLocation } from '../lib/storyService';
import { supabase } from '../lib/supabaseClient';

const MAX_SECONDS = 15;
type Params = { storyKind?: StoryKind; placeId?: string; placeName?: string; placeLatitude?: number; placeLongitude?: number; universeId?: string; universeName?: string };
type Place = { id: string; name: string; cover_image_url: string | null; detail?: string };
type Media = { uri: string; mime: string; type: 'video' | 'image' };
const toPlace = (row: any): Place => ({ id: row.id, name: row.name, cover_image_url: row.cover_image_url || null, detail: [row.street, row.city].filter(Boolean).join(', ') });
const decode = (base64: string) => { const text = atob(base64), bytes = new Uint8Array(text.length); for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i); return bytes; };

export default function StoryUploadScreen() {
  const navigation = useNavigation<any>(), route = useRoute<any>(), copy = useReleaseCopy(), c = useStepColors(), { user } = useAuth();
  const { storyKind: wantedKind, placeId: fixedId, placeName: fixedName, universeId, universeName } = (route.params as Params) || {};
  const [access, setAccess] = useState<'checking' | 'ok' | 'signin' | 'blocked'>('checking'), [blocked, setBlocked] = useState('');
  const [chosen, setChosen] = useState<Place | null>(null), [media, setMedia] = useState<Media | null>(null), [camera, setCamera] = useState(false), [caption, setCaption] = useState('');
  const [owner, setOwner] = useState(false), [keep, setKeep] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), [done, setDone] = useState<StoryKind | ''>('');
  const pending = useRef<{ uri: string; placeId: string; path: string } | null>(null), working = useRef(false);
  const placeId = chosen?.id || fixedId, placeName = chosen?.name || fixedName;

  const check = async () => {
    setAccess('checking');
    try { const { data } = await supabase.auth.getUser(); if (!data.user) { setAccess('signin'); return; } const result = await canUserCreateStory(data.user.id); setBlocked(result.reason || ''); setAccess(result.allowed ? 'ok' : 'blocked'); }
    catch { setBlocked(''); setAccess('blocked'); }
  };
  useEffect(() => { void check(); }, [user?.id]);
  // Only a verified owner of this place may keep a story on the page.
  useEffect(() => {
    let current = true; setOwner(false); setKeep(false);
    if (placeId && user) hasStoryOwnerAccess(supabase, placeId).then(allowed => { if (!current) return; setOwner(allowed); setKeep(allowed && wantedKind === 'owner_highlight'); }).catch(() => {});
    return () => { current = false; };
  }, [placeId, wantedKind, user?.id]);

  const take = (next: Media) => { setProblem(''); if (!storyMediaDetails(next.uri, next.mime)) { setProblem('Choose a JPEG, PNG, WebP, HEIC, MP4, MOV or WebM file.'); return; } setMedia(next); setCamera(false); };
  const pickFromPhone = async () => {
    setProblem('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.All, allowsEditing: true, aspect: [9, 16], quality: 0.8, videoMaxDuration: MAX_SECONDS }), asset = result.canceled ? null : result.assets[0];
      if (!asset) return;
      setCamera(false);
      if (asset.type === 'video' && asset.duration && asset.duration > MAX_SECONDS * 1000) { setProblem('That video is too long. Choose one of up to 15 seconds.'); return; }
      take({ uri: asset.uri, mime: asset.mimeType || '', type: asset.type === 'video' ? 'video' : 'image' });
    } catch (failure) { console.warn('[story pick]', failure); setCamera(false); setProblem('Your photos could not open. Allow photos for Tavvy in your phone settings.'); }
  };
  const post = async () => {
    if (!media || !placeId || working.current) return; working.current = true; setBusy(true); setProblem('');
    const kind: StoryKind = keep ? 'owner_highlight' : 'customer';
    try {
      const { data: { user: person } } = await supabase.auth.getUser(); if (!person) throw new Error('Sign in to post a story.');
      const details = storyMediaDetails(media.uri, media.mime); if (!details) throw new Error('Choose a JPEG, PNG, WebP, HEIC, MP4, MOV or WebM file.');
      const location = kind === 'customer' ? await getCurrentLocation() : null; if (kind === 'customer' && !location) throw new Error('Allow location access to share a customer story from this place.');
      // An uncertain post is retried with the same upload, so nothing is posted twice.
      let path = pending.current?.uri === media.uri && pending.current.placeId === placeId ? pending.current.path : '';
      if (!path) {
        const allowed = await getStoryPublishAccess(supabase, placeId, kind, location), file = await FileSystem.getInfoAsync(media.uri);
        if (!file.exists) throw new Error('This photo or video is no longer on your phone. Choose it again.');
        if (file.size > allowed.max_media_bytes) throw new Error('Choose a photo or video smaller than 50 MB.');
        path = `${person.id}/${placeId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${details.extension}`;
        const base64 = await FileSystem.readAsStringAsync(media.uri, { encoding: FileSystem.EncodingType.Base64 });
        const { error } = await supabase.storage.from('place-stories').upload(path, decode(base64), { contentType: details.mime, upsert: false });
        if (error) { try { await supabase.storage.from('place-stories').remove([path]); } catch { /* Nothing was published. */ } throw new Error('The upload did not finish. Check your connection and try again.'); }
        pending.current = { uri: media.uri, placeId, path };
      }
      await publishUploadedStory(supabase, { placeId, mediaPath: path, mediaType: details.type, kind, caption, location, universeId });
      pending.current = null; setDone(kind);
    } catch (failure) { if (failure instanceof StoryPublishError && !failure.keepUpload) pending.current = null; console.warn('[story]', failure); setProblem((failure as Error).message || 'We could not finish this story request. Check your connection and try again.'); }
    finally { working.current = false; setBusy(false); }
  };

  const leave = () => navigation.goBack(), note = !!problem && <Note>{copy(problem)}</Note>, of = fixedId ? 2 : 3, kicker = placeName || universeName;
  if (done) return <StepScreen step={0} of={0} scrollKey="done"><Done title={copy('Your story is live')} detail={copy(done === 'owner_highlight' ? 'People can see it until you remove it.' : 'People can see it for 72 hours.')} button={copy('Done')} onPress={leave} /></StepScreen>;
  if (access !== 'ok' && !media) return <StepScreen step={0} of={0} scrollKey="access" onBack={leave}><Title kicker={kicker}>{copy('Add a story')}</Title>
    {access === 'checking' ? <Hint>{copy('Loading…')}</Hint> : access === 'signin' ? <><Hint>{copy('Sign in to post a story.')}</Hint><Main text={copy('Sign in')} onPress={() => navigation.navigate('Login', { returnTo: route.name, returnParams: route.params })} /></> : <><Note>{copy(blocked || 'We could not connect. Check your internet and try again.')}</Note><Main text={copy('Try again')} onPress={() => void check()} /></>}</StepScreen>;
  if (camera) return <StoryCamera onTake={take} onPick={() => void pickFromPhone()} onClose={() => setCamera(false)} />;
  if (!media) return <StepScreen step={1} of={of} scrollKey="pick" onBack={leave}>
    <Title kicker={kicker}>{copy('Add a story')}</Title>
    <Text style={{ color: c.text, fontSize: 17, lineHeight: 25, marginTop: -8, marginBottom: 8 }}>{copy(keep ? 'Show your food, your team or your place. It stays until you remove it.' : 'Post it while you are there. People see it for 72 hours.')}</Text>
    {note}<Main text={copy('Take a photo or video')} onPress={() => { setProblem(''); setCamera(true); }} /><Quiet text={copy('Choose from your phone')} onPress={() => void pickFromPhone()} />
  </StepScreen>;
  if (!placeId) return <StepScreen step={2} of={3} scrollKey="place" onBack={() => { setProblem(''); setMedia(null); }}><Title kicker={universeName}>{copy('Which place is it?')}</Title><PlaceChoice universeId={universeId} onPick={place => { setProblem(''); setChosen(place); }} onAdd={() => navigation.navigate('Add')} /></StepScreen>;
  return <StepScreen step={of} of={of} scrollKey="share" onBack={busy ? undefined : () => { setProblem(''); if (fixedId) setMedia(null); else setChosen(null); }}>
    <Title kicker={fixedId ? placeName : undefined}>{copy('Ready to share?')}</Title>
    <View style={{ height: 320, borderRadius: 22, overflow: 'hidden', backgroundColor: '#000' }}>{media.type === 'video' ? <Video source={{ uri: media.uri }} style={{ flex: 1 }} resizeMode={ResizeMode.CONTAIN} shouldPlay={!busy} isLooping useNativeControls /> : <Image source={{ uri: media.uri }} style={{ flex: 1 }} resizeMode="contain" accessibilityLabel={copy('Your photo')} />}</View>
    {!busy && <Quiet text={copy('Change photo or video')} onPress={() => { setProblem(''); setMedia(null); }} />}
    {!fixedId && <Row icon="location-outline" text={placeName || ''} onPress={() => { if (!busy) { setProblem(''); setChosen(null); } }} />}<View style={{ height: 8 }} />
    <Field label={copy('Say something (optional)')} multiline maxLength={500} editable={!busy} value={caption} onChangeText={setCaption} />
    {owner && <Toggle title={copy('Keep it on the page')} detail={copy(keep ? 'It stays until you remove it.' : 'Off: it disappears after 72 hours.')} on={keep} onChange={next => { if (!busy) setKeep(next); }} />}
    {note}<Main text={copy(busy ? 'Posting…' : 'Post story')} disabled={busy} onPress={() => void post()} />{(busy || !keep) && <Hint center>{copy(busy ? 'Keep this screen open until it is done.' : 'We check your location to make sure you are at the place.')}</Hint>}
  </StepScreen>;
}

/** The person always chooses: a story must never land on a guessed place. Inside a Universe, only its own places are offered. */
function PlaceChoice({ universeId, onPick, onAdd }: { universeId?: string; onPick: (place: Place) => void; onAdd: () => void }) {
  const copy = useReleaseCopy(), c = useStepColors(), [text, setText] = useState(''), [list, setList] = useState<Place[]>([]), [near, setNear] = useState<Place[]>([]), [inside, setInside] = useState<string[] | null>(null), [state, setState] = useState<'' | 'none' | 'failed'>(''), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!universeId) return; let active = true;
    supabase.from('atlas_universe_places').select('place_id').eq('universe_id', universeId).limit(1000).then(({ data, error }) => { if (!active) return; if (error) setState('failed'); else setInside((data || []).map(row => row.place_id)); });
    return () => { active = false; };
  }, [universeId, attempt]);
  useEffect(() => { let active = true; void getCurrentLocation().then(spot => spot ? findPlacesAtAddress(spot) : []).then(rows => { if (active) setNear(rows.map(toPlace)); }).catch(() => {}); return () => { active = false; }; }, []);
  useEffect(() => {
    const words = text.trim(); if (universeId && !inside) return; setState(''); if (words.length < 2 && !inside) { setList([]); return; }
    let active = true; const timer = setTimeout(async () => {
      let query = supabase.from('places').select('id, name, cover_image_url, street, city').order('name').limit(words ? 12 : 30);
      if (inside) query = query.in('id', inside.slice(0, 200)); if (words.length >= 2) query = query.ilike('name', `%${words.replace(/[%_\\]/g, '\\$&')}%`);
      const { data, error } = await query; if (!active) return; setList((data || []).map(toPlace)); setState(error ? 'failed' : data?.length ? '' : 'none');
    }, words ? 350 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [text, inside, universeId, attempt]);
  const row = (item: Place) => <TouchableOpacity key={item.id} accessibilityRole="button" onPress={() => onPick(item)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 66, padding: 10, borderRadius: 18, backgroundColor: c.panel, marginBottom: 9 }}>
    <View style={{ width: 46, height: 46, borderRadius: 14, overflow: 'hidden', backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}>{item.cover_image_url ? <Image source={{ uri: item.cover_image_url }} style={{ width: 46, height: 46 }} /> : <Ionicons name="location-outline" size={22} color={c.link} />}</View>
    <View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17, lineHeight: 23, fontWeight: '600' }}>{item.name}</Text>{!!item.detail && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21 }}>{item.detail}</Text>}</View></TouchableOpacity>;
  const close = text ? [] : near.filter(item => !universeId || inside?.includes(item.id)).slice(0, 4), rest = list.filter(item => !close.some(other => other.id === item.id));
  if (universeId && !inside && state !== 'failed') return <Hint>{copy('Loading…')}</Hint>;
  return <><Field accessibilityLabel={copy('Search a place by name')} placeholder={copy('Search a place by name')} autoCorrect={false} returnKeyType="search" value={text} onChangeText={setText} />
    {close.length > 0 && <><Heading>{copy('Places near you')}</Heading>{close.map(row)}</>}{rest.length > 0 && <View style={{ marginTop: close.length ? 14 : 0 }}>{rest.map(row)}</View>}
    {state === 'failed' && <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => setAttempt(attempt + 1)} /></>}
    {state === 'none' && <><Hint>{copy(text.trim() ? 'No place found with that name.' : 'No places are listed here yet.')}</Hint>{!universeId && <Quiet text={copy('Add a place')} onPress={onAdd} />}</>}</>;
}

/** Full-screen camera. One round button; Photo or Video decides what it does. */
function StoryCamera({ onTake, onPick, onClose }: { onTake: (media: Media) => void; onPick: () => void; onClose: () => void }) {
  const copy = useReleaseCopy(), insets = useSafeAreaInsets(), camera = useRef<CameraView>(null), alive = useRef(true), asked = useRef(false);
  const [seeing, askSeeing] = useCameraPermissions(), [hearing, askHearing] = useMicrophonePermissions(), [mode, setMode] = useState<'picture' | 'video'>('picture'), [facing, setFacing] = useState<CameraType>('back');
  const [ready, setReady] = useState(false), [recording, setRecording] = useState(false), [taking, setTaking] = useState(false), [seconds, setSeconds] = useState(0), [problem, setProblem] = useState('');
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const allow = async (settings: boolean) => { const first = await askSeeing(), second = await askHearing(); if (settings && !(first.granted && second.granted) && !((first.granted || first.canAskAgain) && (second.granted || second.canAskAgain))) void Linking.openSettings().catch(() => {}); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!seeing || !hearing || asked.current) return; asked.current = true; if (!seeing.granted || !hearing.granted) void allow(false); }, [seeing, hearing]);
  useEffect(() => { if (!recording) { setSeconds(0); return; } const timer = setInterval(() => setSeconds(value => value + 1), 1000); return () => clearInterval(timer); }, [recording]);
  const stop = () => { try { camera.current?.stopRecording(); } catch (failure) { console.warn('[story stop]', failure); } };
  useEffect(() => { if (recording && seconds >= MAX_SECONDS) stop(); }, [recording, seconds]);
  const press = async () => {
    if (recording) { stop(); return; } if (!camera.current || taking) return; setProblem('');
    if (mode === 'video') {
      setRecording(true);
      try { const video = await camera.current.recordAsync({ maxDuration: MAX_SECONDS }); if (alive.current && video?.uri) onTake({ uri: video.uri, mime: '', type: 'video' }); }
      catch (failure) { console.warn('[story video]', failure); if (alive.current) setProblem('The video did not record. Please try again.'); } finally { if (alive.current) setRecording(false); }
    } else {
      setTaking(true);
      try { const photo = await camera.current.takePictureAsync({ quality: 0.8 }); if (alive.current && photo?.uri) onTake({ uri: photo.uri, mime: 'image/jpeg', type: 'image' }); }
      catch (failure) { console.warn('[story photo]', failure); if (alive.current) setProblem('The photo was not taken. Please try again.'); } finally { if (alive.current) setTaking(false); }
    }
  };
  if (!seeing?.granted || !hearing?.granted) return <StepScreen step={0} of={0} scrollKey="allow" onBack={onClose}><Title>{copy('Allow the camera and microphone')}</Title><Hint>{copy('Tavvy uses them only while you take a photo or video here.')}</Hint><Main text={copy('Allow')} onPress={() => void allow(true)} /><Quiet text={copy('Choose from your phone')} onPress={onPick} /></StepScreen>;
  const round = (icon: any, label: string, action: () => void) => <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy(label)} onPress={action} style={s.round}><Ionicons name={icon} size={24} color="#fff" /></TouchableOpacity>;
  return <View style={{ flex: 1, backgroundColor: '#000' }}><CameraView ref={camera} style={StyleSheet.absoluteFill} facing={facing} mode={mode} onCameraReady={() => setReady(true)} />
    <View style={[s.top, { top: insets.top + 8 }]}>{recording ? <View style={s.round0} /> : round('close', 'Close', onClose)}{recording && <Text accessibilityLiveRegion="polite" style={s.pill}>{`${seconds} / ${MAX_SECONDS}`}</Text>}{recording ? <View style={s.round0} /> : round('camera-reverse-outline', 'Turn the camera', () => setFacing(facing === 'back' ? 'front' : 'back'))}</View>
    <View style={[s.bottom, { bottom: insets.bottom + 28 }]}>
      {!!problem && <Text accessibilityRole="alert" style={s.pill}>{copy(problem)}</Text>}
      {recording ? <Text style={s.pill}>{copy('Tap to stop')}</Text> : <View style={s.modes}>{([['picture', 'Photo'], ['video', 'Video']] as const).map(([value, label]) => <TouchableOpacity key={value} accessibilityRole="button" accessibilityState={{ selected: mode === value }} disabled={taking} onPress={() => setMode(value)} style={[s.mode, mode === value && { backgroundColor: '#fff' }]}><Text style={{ color: mode === value ? '#111' : '#fff', fontSize: 16, fontWeight: '600' }}>{copy(label)}</Text></TouchableOpacity>)}</View>}
      <View style={s.controls}>{recording ? <View style={s.round0} /> : round('images-outline', 'Choose from your phone', onPick)}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy(recording ? 'Stop' : mode === 'video' ? 'Start the video' : 'Take the photo')} disabled={!ready || taking} onPress={() => void press()} style={[s.shutter, (!ready || taking) && { opacity: 0.5 }]}><View style={recording ? s.square : [s.dot, { backgroundColor: mode === 'video' ? '#EF4444' : '#fff' }]} /></TouchableOpacity><View style={s.round0} /></View>
    </View>
  </View>;
}
const s = StyleSheet.create({
  top: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, bottom: { position: 'absolute', left: 20, right: 20, alignItems: 'center', gap: 20 }, controls: { flexDirection: 'row', alignItems: 'center', gap: 38 },
  round: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }, round0: { width: 50, height: 50 }, pill: { color: '#fff', fontSize: 16, lineHeight: 22, fontWeight: '600', backgroundColor: 'rgba(0,0,0,0.62)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 19, overflow: 'hidden', textAlign: 'center' },
  modes: { flexDirection: 'row', borderRadius: 24, padding: 3, backgroundColor: 'rgba(0,0,0,0.5)' }, mode: { minHeight: 44, borderRadius: 22, paddingHorizontal: 22, justifyContent: 'center' },
  shutter: { width: 80, height: 80, borderRadius: 40, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }, dot: { width: 62, height: 62, borderRadius: 31 }, square: { width: 30, height: 30, borderRadius: 6, backgroundColor: '#EF4444' },
});
