import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { useReviewWord } from '../hooks/useCatalogCopy';
import { useThemeContext } from '../contexts/ThemeContext';
import type { AnswerFact, AnswerFactKind, AnswerNeed, PlaceAnswer } from '../lib/placeAnswer';
import type { ReviewTileKey, ReviewTopic } from '../lib/placeReviewSummary';

const TITLE: Record<AnswerFactKind, string> = { known: 'Known for', feels: 'Feels', care: 'Heads Up' };
const ICON: Record<AnswerFactKind, keyof typeof Ionicons.glyphMap> = { known: 'checkmark', feels: 'happy-outline', care: 'warning-outline' };

export interface PlaceAnswerProps {
  answer: PlaceAnswer;
  /** card: search and map results. full: the place page, with "What are you looking for?". */
  variant: 'card' | 'full';
  onOpen?: (section: ReviewTileKey, topic: ReviewTopic) => void;
  action?: React.ReactNode;
}

/** What a place is about, and whether it suits you. Mirrors web components/PlaceAnswerView.tsx. */
export default function PlaceAnswerView({ answer, variant, onOpen, action }: PlaceAnswerProps) {
  const { isDark } = useThemeContext();
  const copy = useReleaseCopy(), spoken = useReviewWord();
  const { i18n } = useTranslation('translation');
  const [wanted, setWanted] = useState<string[] | null>(null);
  const c = isDark ? DARK : LIGHT;
  const card = variant === 'card';
  const english = (i18n?.resolvedLanguage || i18n?.language || 'en').split('-')[0] === 'en';
  const fill = (message: string, values: Record<string, string | number>) => Object.entries(values).reduce((out, [key, value]) => out.replace(`{{${key}}}`, String(value)), copy(message));
  // The sentence is English grammar; other languages lead with the three facts.
  const sentence = english ? answer.sentence : undefined;
  const people = answer.people === 1 ? copy('1 person in the last 6 months') : fill('{{count}} people in the last 6 months', { count: answer.people });
  const said = (topic: ReviewTopic) => fill('{{count}} of {{total}} said “{{word}}”', { count: topic.count, total: answer.people, word: spoken(topic.label) });
  const tone: Record<AnswerFactKind, { soft: string; strong: string }> = { known: { soft: c.knownSoft, strong: c.known }, feels: { soft: c.feelsSoft, strong: c.feels }, care: { soft: c.careSoft, strong: c.care } };

  const fact = ({ kind, section, topic }: AnswerFact) => {
    const label = `${copy(TITLE[kind])}: ${spoken(topic.label)}. ${said(topic)}`;
    const inner = card
      ? <><Ionicons name={ICON[kind]} size={15} color={tone[kind].strong} /><Text style={[styles.tag, { color: c.text }]}>{spoken(topic.label)}</Text></>
      : <>
        <View style={[styles.icon, { backgroundColor: tone[kind].strong }]}><Ionicons name={ICON[kind]} size={23} color={c.onIcon} /></View>
        <View style={styles.grow}><Text style={[styles.small, { color: c.muted }]}>{copy(TITLE[kind])}</Text><Text style={[styles.word, { color: c.text }]}>{spoken(topic.label)}</Text></View>
        <View><Text style={[styles.count, { color: c.text }]}>{topic.count}</Text><Text style={[styles.of, { color: c.muted }]}>{fill('of {{count}}', { count: answer.people })}</Text></View>
      </>;
    const style = [card ? styles.tagBox : styles.fact, { backgroundColor: tone[kind].soft }];
    return onOpen
      ? <Pressable key={kind} accessibilityRole="button" accessibilityLabel={label} onPress={() => onOpen(section, topic)} style={style}>{inner}</Pressable>
      : <View key={kind} accessible accessibilityLabel={label} style={style}>{inner}</View>;
  };

  const chosen = wanted || answer.needs.filter(need => need.verdict !== 'unknown').slice(0, 3).map(need => need.id);
  const toggle = (id: string) => setWanted(chosen.includes(id) ? chosen.filter(item => item !== id) : [...chosen, id]);
  const verdict = (need: AnswerNeed) => {
    const kind: AnswerFactKind | undefined = need.verdict === 'yes' ? 'known' : need.verdict === 'careful' ? 'care' : undefined;
    const lines = [need.yes, need.concern].filter(Boolean) as ReviewTopic[];
    if (need.verdict === 'careful') lines.reverse();
    return <View key={need.id} accessible style={[styles.answer, { borderTopColor: c.line }]}>
      <View style={[styles.iconSmall, { backgroundColor: kind ? tone[kind].strong : c.chip }]}>{kind ? <Ionicons name={ICON[kind]} size={19} color={c.onIcon} /> : <Text style={[styles.question, { color: c.muted }]}>?</Text>}</View>
      <View style={styles.grow}>
        <Text style={[styles.verdict, { color: c.text }]}>{copy(need.label)}{need.verdict === 'unknown' ? '' : `: ${copy(need.verdict === 'yes' ? 'yes' : need.verdict === 'careful' ? 'careful' : 'too early to say')}`}</Text>
        <Text style={[styles.small, { color: c.muted }]}>{lines.length ? lines.map(said).join(' · ') : copy('No one has said yet')}</Text>
      </View>
    </View>;
  };

  return <View>
    {sentence ? <Text style={[card ? styles.sayCard : styles.say, { color: c.text }]}>{sentence}</Text> : answer.early && !card ? <Text style={[styles.say, { color: c.text }]}>{copy('First impressions')}</Text> : null}
    <View style={styles.people}><Text style={[card ? styles.peopleCard : styles.small, styles.grow, { color: c.muted }]}>{card && answer.early ? `${copy('First impressions')} · ${people}` : people}</Text>{action}</View>
    {answer.facts.length > 0 && <View style={card ? styles.tags : styles.facts}>{answer.facts.map(fact)}</View>}
    {!card && answer.needs.length > 0 && <View style={styles.needs}>
      <Text accessibilityRole="header" style={[styles.ask, { color: c.text }]}>{copy('What are you looking for?')}</Text>
      <View style={styles.wants}>{answer.needs.map(need => {
        const on = chosen.includes(need.id);
        return <Pressable key={need.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => toggle(need.id)} style={[styles.want, { backgroundColor: on ? c.text : c.chip }]}><Text style={[styles.wantText, { color: on ? c.page : c.text }, on && styles.wantOn]}>{copy(need.label)}</Text></Pressable>;
      })}</View>
      <View accessibilityLiveRegion="polite">{answer.needs.filter(need => chosen.includes(need.id)).map(verdict)}</View>
    </View>}
  </View>;
}

const LIGHT = { text: '#21152E', muted: '#62536F', page: '#FFFFFF', chip: '#F1EDF6', line: '#E6DFEC', known: '#007F86', knownSoft: '#DDF1F1', feels: '#8A05BE', feelsSoft: '#F1E2F9', care: '#9A5B00', careSoft: '#FFEFD0', onIcon: '#FFFFFF' };
const DARK = { text: '#FAF7FF', muted: '#C7B9D5', page: '#120D1C', chip: '#30223F', line: '#3A2B4A', known: '#5FD3D8', knownSoft: '#173B40', feels: '#D9A6F5', feelsSoft: '#3D2352', care: '#FFC463', careSoft: '#43301A', onIcon: '#1A1024' };
const squircle = { borderCurve: 'continuous' as const };

const styles = StyleSheet.create({
  grow: { flex: 1 },
  say: { fontSize: 26, lineHeight: 31, fontWeight: '600', letterSpacing: -0.5, marginBottom: 6 },
  sayCard: { fontSize: 15, lineHeight: 20, fontWeight: '600', marginBottom: 2 },
  people: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  peopleCard: { fontSize: 13, lineHeight: 18 },
  small: { fontSize: 14, lineHeight: 19 },
  facts: { gap: 10, marginTop: 16 },
  fact: { ...squircle, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingVertical: 12, paddingLeft: 13, paddingRight: 16, borderRadius: 20 },
  icon: { ...squircle, width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  iconSmall: { ...squircle, width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  word: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.3 },
  count: { fontSize: 20, lineHeight: 24, fontWeight: '600', textAlign: 'right', fontVariant: ['tabular-nums'] },
  of: { fontSize: 13, lineHeight: 17, textAlign: 'right', fontVariant: ['tabular-nums'] },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  tagBox: { ...squircle, flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 30, paddingVertical: 4, paddingLeft: 7, paddingRight: 10, borderRadius: 9 },
  tag: { fontSize: 14, lineHeight: 18, fontWeight: '600', flexShrink: 1 },
  needs: { marginTop: 24 },
  ask: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  wants: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, marginBottom: 14 },
  want: { minHeight: 44, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 22, justifyContent: 'center' },
  wantText: { fontSize: 15, lineHeight: 20 },
  wantOn: { fontWeight: '600' },
  answer: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth },
  question: { fontSize: 17, fontWeight: '700' },
  verdict: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
});
