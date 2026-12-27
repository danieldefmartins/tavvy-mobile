/** Places you saved, newest first. */
import React, { useCallback, useEffect, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import PlaceRow, { UndoBar } from '../components/PlaceRow';
import { withScreenErrorBoundary } from '../components/ScreenErrorBoundary';
import { Field, Hint, Main, Note, Quiet, StepScreen, Title } from '../components/steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useCatalogCopy } from '../hooks/useCatalogCopy';
import { SAVED_KEY, useSavedPlaces } from '../hooks/useFavorite';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { SavedPlace, removeSavedPlace, restoreSavedPlace } from '../lib/savedPlaces';
import { supabase } from '../lib/supabaseClient';

function SavedScreen() {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), word = useCatalogCopy(), client = useQueryClient(), { user } = useAuth(), { data, isError, refetch } = useSavedPlaces();
  const [text, setText] = useState(''), [gone, setGone] = useState<SavedPlace | null>(null), [problem, setProblem] = useState('');
  useFocusEffect(useCallback(() => { if (user) void refetch(); }, [user?.id]));
  useEffect(() => { setGone(null); setProblem(''); setText(''); }, [user?.id]);
  const key = [SAVED_KEY, user?.id, 'list'], places = data || [], query = text.trim().toLowerCase(), shown = places.filter(place => `${place.name} ${place.category} ${place.where}`.toLowerCase().includes(query));
  const put = (place: SavedPlace) => client.setQueryData<SavedPlace[]>(key, rows => (rows || []).some(row => row.key === place.key) ? rows : [...(rows || []), place].sort((a, b) => b.savedAt.localeCompare(a.savedAt)));
  const take = (place: SavedPlace) => client.setQueryData<SavedPlace[]>(key, rows => (rows || []).filter(row => row.key !== place.key));
  const done = (placeId: string) => client.invalidateQueries({ queryKey: [SAVED_KEY, user?.id, 'one', placeId] });
  const remove = async (place: SavedPlace) => { if (!user) return; setProblem(''); take(place); setGone(place); try { await removeSavedPlace(supabase, user.id, place.placeId, place.source); void done(place.placeId); } catch { put(place); setGone(null); setProblem('That did not save. Check your internet and try again.'); } };
  const undo = async () => { if (!user || !gone) return; const place = gone; setGone(null); put(place); try { await restoreSavedPlace(supabase, user.id, place); void done(place.placeId); } catch { take(place); setProblem('That did not save. Check your internet and try again.'); } };
  return <StepScreen step={0} of={0}><Title>{copy('Saved')}</Title>
    {!user ? <><Hint>{copy('Keep the places you want to go to. They show up here, on your phone and on the web.')}</Hint><Main text={copy('Sign in')} onPress={() => navigation.navigate('Login', { returnTo: 'SavedMain' })} /></>
      : isError && !data ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => void refetch()} /></>
      : !data ? <Hint>{copy('Loading…')}</Hint>
      : !places.length && !gone ? <><Note>{copy('Nothing saved yet. Tap Save on any place and it will be here.')}</Note><Main text={copy('Find a place')} onPress={() => navigation.getParent()?.navigate('Home')} /></>
      : <>{places.length > 6 && <Field accessibilityLabel={copy('Search')} placeholder={copy('Search')} value={text} onChangeText={setText} />}
        {shown.map(place => <PlaceRow key={place.key} name={place.name} photo={place.photo} line={[place.category && word(place.category), place.where].filter(Boolean).join(' · ')} onPress={() => navigation.navigate('Home', { screen: 'PlaceDetails', params: { placeId: place.placeId } })} action={{ icon: 'bookmark', label: `${copy('Remove')}: ${place.name}`, onPress: () => void remove(place) }} />)}
        {!!query && !shown.length && <Note>{copy('Nothing matches that. Try another word.')}</Note>}</>}
    {!!problem && <Note>{copy(problem)}</Note>}
    {gone && <UndoBar text={`${gone.name} · ${copy('Removed')}`} undo={copy('Undo')} onUndo={() => void undo()} />}
  </StepScreen>;
}
export default withScreenErrorBoundary(SavedScreen, 'Saved');
