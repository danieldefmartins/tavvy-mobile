/** Saved places for the signed-in person. The list itself lives in lib/savedPlaces, shared with the website. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { isPlaceSaved, listSavedPlaces, removeSavedPlace, savePlace } from '../lib/savedPlaces';
import { supabase } from '../lib/supabaseClient';

export const SAVED_KEY = 'saved-places';
export function useSavedPlaces() { const { user } = useAuth(); return useQuery({ queryKey: [SAVED_KEY, user?.id, 'list'], enabled: !!user, queryFn: () => listSavedPlaces(supabase, user!.id) }); }
export function useIsFavorite(placeId: string) { const { user } = useAuth(); return useQuery({ queryKey: [SAVED_KEY, user?.id, 'one', placeId], enabled: !!user && !!placeId, queryFn: () => isPlaceSaved(supabase, user!.id, placeId) }); }
function useChange<T>(change: (userId: string, value: T) => Promise<void>) { const client = useQueryClient(), { user } = useAuth(); return useMutation({ mutationFn: async (value: T) => { if (!user) throw new Error('Sign in first.'); await change(user.id, value); }, onSuccess: () => client.invalidateQueries({ queryKey: [SAVED_KEY, user?.id] }) }); }
export const useAddFavorite = () => useChange<{ placeId: string }>((userId, { placeId }) => savePlace(supabase, userId, placeId));
export const useRemoveAllFavoritesForPlace = () => useChange<string>((userId, placeId) => removeSavedPlace(supabase, userId, placeId));
