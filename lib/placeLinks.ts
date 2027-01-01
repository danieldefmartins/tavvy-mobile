/**
 * A shared place link (https://tavvy.com/app/place/<id>, see placeShare.ts) opens that place in the app.
 * Android hands these links over by itself only after the website carries the verification file; iPhone needs
 * "Associated Domains" as well. tavvy://place/<id> works on both without either.
 */
import { useEffect, useRef } from 'react';
import { Linking } from 'react-native';
import { normalizePlaceShareId } from './placeShare';

export function placeIdFromLink(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const match = /^(?:https:\/\/(?:www\.)?tavvy\.com\/app\/place|tavvy:\/\/place)\/([^/?#]+)/i.exec(url);
  if (!match) return null;
  try { return normalizePlaceShareId(decodeURIComponent(match[1])); } catch { return null; }
}
type Navigation = { isReady(): boolean; navigate(...args: any[]): void };
/** Returns what to call once the pages are ready: a link that started the app waits until then. */
export function usePlaceLinks(navigation: Navigation): () => void {
  const waiting = useRef<string | null>(null);
  const open = () => {
    if (!waiting.current || !navigation.isReady()) return;
    const placeId = waiting.current; waiting.current = null;
    // initial: false keeps the home page underneath, so Back does not close the app.
    navigation.navigate('Home', { screen: 'PlaceDetails', params: { placeId }, initial: false });
  };
  useEffect(() => {
    const receive = (url: string | null) => { const id = placeIdFromLink(url); if (id) { waiting.current = id; open(); } };
    const listener = Linking.addEventListener('url', ({ url }) => receive(url));
    void Linking.getInitialURL().then(receive).catch(() => {});
    return () => listener.remove();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return open;
}
