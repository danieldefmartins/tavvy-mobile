/** Edit profile: a photo, a name, a few words. The rest is optional. Same as the website. */
import React, { useCallback, useEffect, useState } from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import AreaField from '../components/pros/AreaField';
import { Field, Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { FoundAddress } from '../lib/geoSearch';
import { uploadAvatar } from '../lib/profileService';
import { PROFILE_SOCIALS, socialHandle, socialUrl } from '../lib/profileSocials';
import { supabase } from '../lib/supabaseClient';

type Area = { city: string; state: string; country: string; zip_code: string };
const NO_AREA: Area = { city: '', state: '', country: '', zip_code: '' };
const areaLabel = (area: Area) => [area.city, area.state, area.country].filter(Boolean).join(', ');
export default function EditProfileScreen({ navigation }: any) {
  const copy = useReleaseCopy(), c = useStepColors(), { user } = useAuth();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading'), [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), [more, setMore] = useState(false);
  const [form, setForm] = useState({ display_name: '', username: '', bio: '', avatar_url: '' }), [socials, setSocials] = useState<Record<string, string>>({}), [picked, setPicked] = useState(''), [area, setArea] = useState<Area>(NO_AREA), [areaText, setAreaText] = useState(''), [found, setFound] = useState<FoundAddress | null>(null);
  const update = (change: Partial<typeof form>) => setForm(value => ({ ...value, ...change }));
  const load = useCallback(async () => {
    if (!user) return; setState('loading');
    const { data, error } = await supabase.from('profiles').select('display_name, username, bio, avatar_url, city, state, country, zip_code, instagram_url, tiktok_url, youtube_url, twitter_url').eq('user_id', user.id).maybeSingle();
    // Never show empty boxes after a failed load: saving them would erase the real profile.
    if (error) { console.warn('[profile]', error); setState('failed'); return; }
    const known = (user.user_metadata || {}) as Record<string, string>, place = { city: data?.city || '', state: data?.state || '', country: data?.country || '', zip_code: data?.zip_code || '' };
    setForm({ display_name: data?.display_name || known.full_name || known.display_name || '', username: data?.username || '', bio: data?.bio || '', avatar_url: data?.avatar_url || known.avatar_url || '' }); setArea(place); setAreaText(areaLabel(place));
    const handles = Object.fromEntries(PROFILE_SOCIALS.map(item => [item.key, socialHandle(item, (data as any)?.[item.key])])); setSocials(handles); setMore(Object.values(handles).some(Boolean)); setState('ready');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  useEffect(() => { void load(); }, [load]);
  const photo = async () => {
    setProblem('');
    try { const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [1, 1], quality: 0.8 }); if (!result.canceled && result.assets[0]) setPicked(result.assets[0].uri); }
    catch (failure) { console.warn('[profile photo]', failure); setProblem('Your photos could not open. Allow photos for Tavvy in your phone settings.'); }
  };
  const save = async () => {
    if (!user || busy) return; setProblem('');
    const links: Record<string, string | null> = {};
    for (const item of PROFILE_SOCIALS) { const url = socialUrl(item, socials[item.key] || ''); if (url === undefined) { setProblem(`${item.label}: ${copy('Name or username')}`); return; } links[item.key] = url; }
    setBusy(true);
    let avatar = form.avatar_url;
    if (picked) { const upload = await uploadAvatar(user.id, picked); if (!upload.success || !upload.url) { setBusy(false); setProblem('That photo did not upload. Please try again.'); return; } avatar = upload.url; setPicked(''); update({ avatar_url: avatar }); }
    const place = !areaText.trim() ? NO_AREA : found ? { city: found.city, state: found.state, country: found.country, zip_code: found.zip } : area;
    const { error } = await supabase.from('profiles').upsert({ user_id: user.id, display_name: form.display_name.trim(), username: form.username.trim() || null, bio: form.bio.trim(), avatar_url: avatar || null, ...place, ...links, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    setBusy(false);
    if (error) { console.warn('[profile save]', error); setProblem(error.code === '23505' ? 'That username is taken. Try another one.' : 'Your profile was not saved. Please try again.'); return; }
    navigation.goBack();
  };
  const face = picked || form.avatar_url;
  return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}><Title>{copy('Edit profile')}</Title>
    {state === 'loading' && <Hint>{copy('Loading…')}</Hint>}{state === 'failed' && <><Note>{copy('Your profile could not load.')}</Note><Main text={copy('Try again')} onPress={() => void load()} /></>}
    {state === 'ready' && <>
      <TouchableOpacity accessibilityRole="button" onPress={() => void photo()} style={{ alignSelf: 'center', alignItems: 'center', gap: 10, marginBottom: 24 }}><View style={{ width: 104, height: 104, borderRadius: 52, overflow: 'hidden', backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}>{face ? <Image source={{ uri: face }} style={{ width: 104, height: 104 }} /> : <Ionicons name="person-outline" size={40} color={c.link} />}</View><Text style={{ color: c.link, fontSize: 16, fontWeight: '700' }}>{copy('Change photo')}</Text></TouchableOpacity>
      <Field label={copy('Your name')} autoComplete="name" maxLength={80} value={form.display_name} onChangeText={display_name => update({ display_name })} />
      <Field label={copy('Username')} autoCapitalize="none" autoCorrect={false} maxLength={30} value={form.username} onChangeText={text => update({ username: text.toLowerCase().replace(/[^a-z0-9_]/g, '') })} />
      <Field label={copy('About you')} multiline maxLength={300} value={form.bio} onChangeText={bio => update({ bio })} />
      <AreaField label={copy('Where you live')} text={areaText} area={found} onChange={(text, next) => { setAreaText(next ? areaLabel({ city: next.city, state: next.state, country: next.country, zip_code: '' }) : text); setFound(next); }} />
      {more ? PROFILE_SOCIALS.map(item => <Field key={item.key} label={item.label} placeholder="@" autoCapitalize="none" autoCorrect={false} value={socials[item.key] || ''} onChangeText={text => setSocials(value => ({ ...value, [item.key]: text }))} />) : <Quiet text={copy('Your social accounts')} onPress={() => setMore(true)} />}
      {!!problem && <Note>{copy(problem)}</Note>}<Main text={copy(busy ? 'Saving…' : 'Save')} disabled={busy || !form.display_name.trim()} onPress={() => void save()} /></>}
  </StepScreen>;
}
