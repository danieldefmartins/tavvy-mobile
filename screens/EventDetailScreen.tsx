/** One event: when, where, how much, and what people say about it. */
import React, { useCallback, useState } from 'react';
import { Image, Linking, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { Chip, Chips, Heading, Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useReviewWord } from '../hooks/useCatalogCopy';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { eventPrice } from '../lib/eventDiscovery';
import { fetchEventSignals, getEventReviewCount, SignalAggregate } from '../lib/eventReviews';
import { TavvyEvent } from '../lib/eventsService';

const GROUPS = [['best_for', 'Good'], ['vibe', 'Feels like'], ['heads_up', 'Know before you go']] as const;
export default function EventDetailScreen() {
  const navigation = useNavigation<any>(), route = useRoute<any>(), copy = useReleaseCopy(), said = useReviewWord(), c = useStepColors(), locale = useTranslation().i18n.language || 'en', event = route.params?.event as TavvyEvent | undefined;
  const [signals, setSignals] = useState<Record<string, SignalAggregate[]>>({}), [count, setCount] = useState(0), [state, setState] = useState<'loading' | 'ready' | 'error'>('loading'), [retry, setRetry] = useState(0), [failed, setFailed] = useState(false);
  useFocusEffect(useCallback(() => {
    let active = true; if (!event) return; setState('loading');
    Promise.all([fetchEventSignals(event.id), getEventReviewCount(event.id)]).then(([rows, total]) => { if (active) { setSignals(rows as any); setCount(total); setState('ready'); } }).catch(() => { if (active) setState('error'); });
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event?.id, retry]));
  if (!event) return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}><Title>{copy('This event is no longer listed')}</Title><Main text={copy('Happening Now')} onPress={() => navigation.navigate('HappeningNow')} /></StepScreen>;
  const open = (url: string) => { setFailed(false); void Linking.openURL(url).catch(() => setFailed(true)); }, start = new Date(event.start_time), price = eventPrice(event), more = event.url && /^https?:\/\//i.test(event.url) ? event.url : '';
  const line = (text: string, strong = false) => !!text && <Text style={{ color: strong ? c.link : c.text, fontSize: 17, lineHeight: 25, fontWeight: strong ? '700' : '400' }}>{text}</Text>;
  return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}>
    {!!event.image_url && <Image source={{ uri: event.image_url }} style={{ width: '100%', height: 220, borderRadius: 22, marginBottom: 20 }} />}
    <View style={{ marginBottom: -6 }}><Title>{event.title}</Title></View>
    {line(Number.isFinite(start.getTime()) ? start.toLocaleString(locale, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : copy('Date not listed'), true)}
    {line([...new Set([event.venue_name, event.address, event.city, event.state].filter(Boolean))].join(', '))}{price !== 'Price not listed' && line(copy(price || ''))}
    <View style={{ marginTop: 16 }}><Chips>{!!more && <Chip on text={copy('Tickets and details')} onPress={() => open(more)} />}{event.lat != null && event.lng != null && <Chip on={!more} text={copy('Directions')} onPress={() => open(`https://www.google.com/maps/search/?api=1&query=${event.lat},${event.lng}`)} />}</Chips></View>{failed && <Note>{copy('That link did not open. Please try again.')}</Note>}
    {!!event.description && <Text style={{ color: c.text, fontSize: 17, lineHeight: 26, marginTop: 20 }}>{event.description}</Text>}
    <Heading>{copy('What people say')}</Heading>
    {state === 'loading' && <Hint>{copy('Loading…')}</Hint>}{state === 'error' && <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => setRetry(value => value + 1)} /></>}
    {state === 'ready' && (count ? <View style={{ backgroundColor: c.panel, borderRadius: 18, padding: 16, gap: 10 }}>{GROUPS.map(([kind, title]) => !!signals[kind]?.length && <View key={kind}><Text style={{ color: c.link, fontSize: 14, fontWeight: '700' }}>{said(title)}</Text><Text style={{ color: c.text, fontSize: 17, lineHeight: 25, marginTop: 2 }}>{[...new Set(signals[kind].slice(0, 5).map(signal => said(signal.label || '')))].join(', ')}</Text></View>)}</View> : <Text style={{ color: c.muted, fontSize: 17, lineHeight: 24 }}>{copy('No reviews yet. Were you there?')}</Text>)}
    <Main text={copy('Tell people how it was')} onPress={() => navigation.navigate('AddReview', { eventId: event.id, eventName: event.title, isEvent: true })} />
  </StepScreen>;
}
