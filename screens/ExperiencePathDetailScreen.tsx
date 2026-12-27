/** One day out: its stops in order, each one tap from its page. */
import React, { useEffect, useState } from 'react';
import { Image, Share, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import ExperiencePathEditor from '../components/ExperiencePathEditor';
import { Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { ExperiencePath, ExperienceStop, loadEditableExperiencePath, loadExperiencePath, loadExperienceStops } from '../lib/experiencePaths';
import { planLength } from '../lib/planLength';
import { supabase } from '../lib/supabaseClient';

export default function ExperiencePathDetailScreen() {
  const navigation = useNavigation<any>(), route = useRoute<any>(), copy = useReleaseCopy(), c = useStepColors(), { user } = useAuth(), id = typeof route.params?.pathId === 'string' ? route.params.pathId : '';
  const [editing, setEditing] = useState(false), [path, setPath] = useState<ExperiencePath | null>(null), [stops, setStops] = useState<ExperienceStop[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(false), [retry, setRetry] = useState(0);
  useEffect(() => {
    if (id === 'new') return;
    let active = true; setLoading(true); setError(false); setPath(null); setStops([]);
    (async () => {
      try {
        const owned = user ? await loadEditableExperiencePath(supabase, id, user.id) : null, result = owned || await loadExperiencePath(supabase, id), items = result ? await loadExperienceStops(supabase, id) : [];
        if (active) { setPath(result); setStops(items); }
      } catch { if (active) setError(true); } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [id, retry, user?.id]);
  if (id === 'new' || editing) return <StepScreen step={0} of={0} onBack={() => id === 'new' ? navigation.goBack() : setEditing(false)}><ExperiencePathEditor pathId={id} onSignIn={() => navigation.navigate('Login', { returnTo: 'ExperiencePathDetail', returnParams: { pathId: id } })} onCancel={() => id === 'new' ? navigation.goBack() : setEditing(false)} onSaved={savedId => { setEditing(false); setRetry(value => value + 1); navigation.setParams({ pathId: savedId, saved: true }); }} /></StepScreen>;
  const share = () => { const url = `https://tavvy.com/app/experience/${id}`; void Share.share({ message: `${path?.title}\n${url}` }).catch(() => {}); };
  return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}>
    {loading ? <Hint>{copy('Loading…')}</Hint> : error ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Main text={copy('Try again')} onPress={() => setRetry(value => value + 1)} /></>
      : !path ? <><Title>{copy('This one is not here')}</Title><Hint>{copy('It may be private or deleted.')}</Hint><Main text={copy('See all experiences')} onPress={() => navigation.navigate('ExperiencePaths')} /></>
      : <>{route.params?.saved && <View style={{ marginBottom: 18, marginTop: -10 }}><Note>{copy(path.is_published ? 'Saved. Anyone with the link can see it.' : 'Saved. Only you can see it.')}</Note></View>}
        {!!path.cover_image_url && <Image source={{ uri: path.cover_image_url }} style={{ width: '100%', height: 210, borderRadius: 22, marginBottom: 18 }} />}
        <Title kicker={[copy(stops.length === 1 ? '1 stop' : '{{count}} stops').replace('{{count}}', String(stops.length)), planLength(path.duration_minutes) && copy(planLength(path.duration_minutes))].filter(Boolean).join(' · ')}>{path.title}</Title>
        {!!path.description && <Text style={{ color: c.text, fontSize: 17, lineHeight: 25, marginTop: -8, marginBottom: 18 }}>{path.description}</Text>}
        {stops.map((stop, index) => <TouchableOpacity key={stop.id} accessibilityRole="button" disabled={!stop.place} onPress={() => navigation.navigate('PlaceDetails', { placeId: stop.place_id })} style={{ flexDirection: 'row', backgroundColor: c.panel, borderRadius: 18, padding: 16, marginBottom: 9 }}>
          <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}><Text style={{ color: c.link, fontSize: 15, fontWeight: '700' }}>{index + 1}</Text></View>
          <View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17, lineHeight: 27, fontWeight: '600' }}>{stop.place ? stop.place.name : copy('This place is no longer listed')}</Text>{!!stop.note && <Text style={{ color: c.muted, fontSize: 16, lineHeight: 23, marginTop: 2 }}>{stop.note}</Text>}</View>{!!stop.place && <Ionicons name="chevron-forward" size={18} color={c.muted} style={{ marginTop: 5 }} />}</TouchableOpacity>)}
        {path.is_published !== false && <Main text={copy('Share')} onPress={share} />}{!!user && user.id === path.owner_id && <Quiet text={copy('Change it')} onPress={() => setEditing(true)} />}</>}
  </StepScreen>;
}
