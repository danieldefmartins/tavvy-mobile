/** Where a food truck or mobile service is now, and where it will be next. Shown on its place page. */
import React from 'react';
import { Linking, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { safeBusinessUrl, validCoordinates } from '../lib/onthego';
import type { MobilePlaceDetails } from '../lib/onthegoDetails';
import { clockWords, stopWords } from '../lib/onthegoWords';
import { useOnTheGoDetails } from '../lib/useOnTheGoDetails';
import { Chip, Chips, Heading, Hint, Note, Quiet, useStepColors } from './steps/StepScreen';

export default function OnTheGoStatus({ canonicalPlaceId, tavvyPlaceId }: { canonicalPlaceId?: string; tavvyPlaceId?: string }) {
  const copy = useReleaseCopy(), state = useOnTheGoDetails({ canonicalPlaceId, tavvyPlaceId });
  if (state.loading || (!state.data && !state.error)) return null;
  return <View>{!!state.error && <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={state.retry} /></>}{state.data && <OnTheGoStatusContent data={state.data} loadMore={state.loadMore} />}</View>;
}
const SOCIAL: [string, string][] = [['website', 'Website'], ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['twitter', 'X'], ['tiktok', 'TikTok']];
export const LiveLine = ({ text }: { text: string }) => { const c = useStepColors(), green = c.panel === '#FFFFFF' ? '#0b6b57' : '#6fdcc0'; return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: green }} /><Text style={{ flex: 1, color: green, fontSize: 17, lineHeight: 23, fontWeight: '700' }}>{text}</Text></View>; };
export function OnTheGoStatusContent({ data, loadMore }: { data: MobilePlaceDetails; loadMore?: () => void }) {
  const copy = useReleaseCopy(), c = useStepColors(), locale = useTranslation().i18n.language || 'en', { place, live, events } = data, [failed, setFailed] = React.useState(false);
  const open = (url: string) => { setFailed(false); void Linking.openURL(url).catch(() => setFailed(true)); }, directions = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, phone = safeBusinessUrl(place.phone, 'phone');
  const big = { color: c.text, fontSize: 18, lineHeight: 24, fontWeight: '600' as const }, plain = { color: c.muted, fontSize: 16, lineHeight: 23 };
  const item = (key: string, title: string, lines: (string | undefined | null | false)[], extra?: React.ReactNode) => <View key={key} style={{ paddingVertical: 8 }}><Text style={[big, { fontSize: 17 }]}>{title}</Text>{lines.filter(Boolean).map((line, n) => <Text key={n} style={plain}>{line}</Text>)}{extra}</View>;
  const specials = (live?.specials || []).filter(special => !special.valid_until || Date.parse(special.valid_until) > Date.now()), links = SOCIAL.map(([key, label]) => [label, safeBusinessUrl(place[key as keyof typeof place] as string)] as const).filter(([, url]) => !!url);
  const link = (label: string, url: string) => <TouchableOpacity key={label} accessibilityRole="link" onPress={() => open(url)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}><Text style={{ color: c.link, fontSize: 16, fontWeight: '600' }}>{label}</Text></TouchableOpacity>;
  return <View style={{ backgroundColor: c.panel, borderRadius: 20, padding: 18, marginVertical: 14, gap: 6 }}>
    {live ? <><LiveLine text={copy('Here until {{time}}').replace('{{time}}', clockWords(live.scheduled_end_at, locale))} /><Text style={big}>{live.session_address || live.location_label}</Text>{!!live.today_note && <Text style={plain}>{live.today_note}</Text>}</>
      : <><Text style={big}>{copy('Not out right now')}</Text>{!events.length && <Text style={plain}>{copy('This business moves around. Its next stops will show here.')}</Text>}</>}
    {(!!live || !!phone) && <View style={{ marginTop: 6 }}><Chips>{!!live && <Chip on text={copy('Directions')} onPress={() => open(directions(live.session_lat, live.session_lng))} />}{!!phone && <Chip on text={copy('Call')} onPress={() => open(phone)} />}</Chips></View>}
    {specials.length > 0 && <View><Heading>{copy('Specials today')}</Heading>{specials.map(special => item(special.id, special.title, [special.description]))}</View>}
    {!!live?.items?.length && <View><Heading>{copy('What they have today')}</Heading>{live.items.map(thing => item(thing.id, thing.name, [thing.description]))}</View>}
    {events.length > 0 && <View><Heading>{copy('Coming stops')}</Heading>{events.map(event => item(event.id, event.event_title || event.location_name, [stopWords(event.scheduled_start, event.scheduled_end, copy, locale), event.location_address, event.event_description], validCoordinates(event.latitude, event.longitude) ? link(copy('Directions'), directions(event.latitude, event.longitude)) : null))}{data.has_more && !!loadMore && <Quiet text={copy('Show more')} onPress={loadMore} />}</View>}
    {!!place.service_area && <Text style={plain}><Text style={{ color: c.text, fontWeight: '600' }}>{copy('Service area')}</Text> {place.service_area}</Text>}{!!place.hours_display && <Text style={plain}><Text style={{ color: c.text, fontWeight: '600' }}>{copy('Usual hours')}</Text> {place.hours_display}</Text>}
    {links.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 }}>{links.map(([label, url]) => link(copy(label), url!))}</View>}{failed && <Hint>{copy('That link did not open. Please try again.')}</Hint>}
  </View>;
}
