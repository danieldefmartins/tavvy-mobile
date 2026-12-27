/** Days out people put together from real places. */
import React, { useCallback, useState } from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Field, Heading, Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { ExperiencePath, loadExperiencePaths, loadOwnedExperiencePaths, matchesPath } from '../lib/experiencePaths';
import { planLength } from '../lib/planLength';
import { supabase } from '../lib/supabaseClient';

export default function ExperiencePathsScreen() {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), c = useStepColors(), { user } = useAuth();
  const [all, setAll] = useState<ExperiencePath[]>([]), [owned, setOwned] = useState<ExperiencePath[]>([]), [state, setState] = useState<'loading' | 'ready' | 'error'>('loading'), [mineFailed, setMineFailed] = useState(false), [retry, setRetry] = useState(0), [text, setText] = useState('');
  useFocusEffect(useCallback(() => {
    let live = true; setMineFailed(false);
    loadExperiencePaths(supabase).then(rows => { if (live) { setAll(rows); setState('ready'); } }).catch(() => { if (live) setState('error'); });
    if (user) loadOwnedExperiencePaths(supabase, user.id).then(rows => { if (live) setOwned(rows); }).catch(() => { if (live) setMineFailed(true); }); else setOwned([]);
    return () => { live = false; };
  }, [user?.id, retry]));
  const others = all.filter(path => !user || path.owner_id !== user.id), shown = others.filter(path => matchesPath(path, text)), again = () => { setState('loading'); setRetry(value => value + 1); };
  const card = (path: ExperiencePath, mine = false) => { const line = [mine && !path.is_published && copy('Only you can see it'), planLength(path.duration_minutes) && copy(planLength(path.duration_minutes)), path.description].filter(Boolean).join(' · ');
    return <TouchableOpacity key={path.id} accessibilityRole="button" onPress={() => navigation.navigate('ExperiencePathDetail', { pathId: path.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, borderRadius: 18, backgroundColor: c.panel, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 9 }}><View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{path.cover_image_url ? <Image source={{ uri: path.cover_image_url }} style={{ width: 46, height: 46 }} /> : <Ionicons name="map-outline" size={22} color={c.link} />}</View><View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17, fontWeight: '600' }}>{path.title}</Text>{!!line && <Text numberOfLines={2} style={{ color: c.muted, fontSize: 15, lineHeight: 20, marginTop: 2 }}>{line}</Text>}</View><Ionicons name="chevron-forward" size={18} color={c.muted} /></TouchableOpacity>; };
  return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}><Title>{copy('Good days out, already planned')}</Title><View style={{ marginTop: -18, marginBottom: 18 }}><Hint>{copy('A few places worth doing together, in the right order.')}</Hint></View>
    {others.length > 6 && <Field accessibilityLabel={copy('Search')} placeholder={copy('Search')} value={text} onChangeText={setText} />}
    {mineFailed && <><Note>{copy('We could not load your own plans.')}</Note><Quiet text={copy('Try again')} onPress={again} /></>}
    {!!owned.length && <><Heading>{copy('Yours')}</Heading>{owned.map(path => card(path, true))}</>}
    {state === 'loading' ? <Hint>{copy('Loading…')}</Hint> : state === 'error' ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={again} /></>
      : shown.length ? <><Heading>{copy('From other people')}</Heading>{shown.map(path => card(path))}</> : <Note>{copy(text ? 'Nothing matches that. Try another word.' : 'Nobody has shared one yet. Yours can be the first: breakfast, a walk, a view, dinner.')}</Note>}
    <Main text={copy('Plan a day out')} onPress={() => navigation.navigate('ExperiencePathDetail', { pathId: 'new' })} />
  </StepScreen>;
}
