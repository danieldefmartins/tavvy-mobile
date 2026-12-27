import i18n from '../i18n';
import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { useReviewWord } from '../hooks/useCatalogCopy';
import { useThemeContext } from '../contexts/ThemeContext';
import PlaceAnswerView from './PlaceAnswerView';
import { cardReviewRows, PlaceReviewSummary, ReviewTileKey, ReviewTopic } from '../lib/placeReviewSummary';

type Tone = ReviewTopic['tone'];
const SECTION_TONE: Record<ReviewTileKey, Tone> = { main: 'neutral', good: 'positive', vibe: 'neutral', headsup: 'concern' };
const ACCENT: Record<Tone, string> = { positive: '#00C2CB', neutral: '#8A05BE', concern: '#F5A623' };
// Bars need enough people to mean something; below this a tiny sample would look like a full bar.
const BAR_MIN_PEOPLE = 5;

/**
 * Shared presentation (mirrors web): one row per section (the core experience, The Good, The
 * Vibe, Heads Up). A row's background is its frequency bar (people who mentioned it out of recent
 * reviewers, one scale per place) with the section label, the word and the count on top; a chevron
 * opens the section's other words. Bar length is frequency, never quality or severity; concerns
 * keep their "!" marker. Search cards and the place Overview show the
 * short answer (PlaceAnswerView); full mode is the Reviews tab, with every word.
 */
export default function PlaceReviewGrid({ summary, mode = 'compact', selectedTopic, onSelect, onOpen, action }: {
  summary: PlaceReviewSummary; explain?: boolean; /** compact: a search or map card. answer: the place page's Overview. full: the Reviews tab, with every word. */
  mode?: 'compact' | 'answer' | 'full'; selectedTopic?: string | null;
  onSelect?: (section: ReviewTileKey, topic: ReviewTopic) => void;
  onOpen?: (section: ReviewTileKey, topic: ReviewTopic) => void;
  /** Short answer only: a control shown beside the number of people (e.g. See experiences). */
  action?: React.ReactNode;
}) {
  const { theme, isDark } = useThemeContext(); const copy = useReleaseCopy(), spoken = useReviewWord();
  const [expanded, setExpanded] = useState<string[]>([]);
  const [about, setAbout] = useState(false);
  const count = summary.recentReviewers || 0;
  const muted = { color: theme.textSecondary };
  if (summary.status !== 'ready') return <Text accessibilityLiveRegion="polite" style={[styles.note, muted]}>{copy(summary.status === 'loading' ? 'Loading recent reviews…' : summary.status === 'empty' ? 'Be the first to share your experience' : 'Recent reviews unavailable')}</Text>;
  if (mode !== 'full') return summary.answer
    ? <PlaceAnswerView answer={summary.answer} variant={mode === 'answer' ? 'full' : 'card'} onOpen={onOpen} action={action} />
    : <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><Text style={[muted, { flex: 1, fontSize: 14, lineHeight: 20 }]}>{copy('No reviews in the last 6 months')}</Text>{action}</View>;
  // With no recent reviews, only show what someone did say; four "nothing yet" lines help nobody.
  const sections = cardReviewRows(summary).filter(section => !!summary.recentReviewers || section.topics.length > 0);
  const toneColor: Record<Tone, string> = { positive: isDark ? '#58D9DE' : '#067A80', neutral: isDark ? '#D9B6FF' : '#74209A', concern: isDark ? '#FFD38A' : '#885000' };
  const fillTint: Record<Tone, string> = { positive: isDark ? '#204b4c' : '#b6e9e8', neutral: isDark ? '#4b315f' : '#e3cef4', concern: isDark ? '#5a3c18' : '#f8dca6' };
  const trackColor = isDark ? '#29252f' : '#f1f0f4';
  // Accent for labels and controls: the logo's teal (text-safe shades), not the purple used for atmosphere.
  const accent = isDark ? '#58D9DE' : '#067A80';
  const showBars = count >= BAR_MIN_PEOPLE;
  const evidenceLine = copy(count === 1 ? 'Early impressions · 1 reviewer' : count > 1 ? '{{count}} people · Last 6 months' : 'No recent reviews').replace('{{count}}', String(count));
  const hasConcern = sections.some(row => row.key === 'headsup' && row.topics.length > 0);
  const emptyText = (key: ReviewTileKey) => copy(key === 'headsup' && count > 0 ? (hasConcern ? 'No other recent concerns reported' : 'No recent concerns reported') : 'More recent reviews needed');
  const width = (topic: ReviewTopic) => showBars ? `${Math.max(2, Math.round((topic.count / Math.max(count, 1)) * 100))}%` : '0%';
  const toneOf = (section: ReviewTileKey, topic: ReviewTopic): Tone => topic.tone === 'concern' ? 'concern' : SECTION_TONE[section] === 'neutral' && section !== 'main' ? 'neutral' : 'positive';
  const toggle = (key: string) => setExpanded(previous => previous.includes(key) ? previous.filter(item => item !== key) : [...previous, key]);
  const labelColor = (section: ReviewTileKey) => section === 'main' ? accent : theme.textSecondary;
  const selectLabel = (topic: ReviewTopic) => `${spoken(topic.label)}, ${topic.count} ${copy('people mentioned this')}. ${copy('See experiences')}`;
  const mark = <View style={styles.mark}><Text style={styles.markText}>!</Text></View>;
  const wordOf = (topic: ReviewTopic) => {
    const olderDate = topic.lastReportedAt ? new Date(topic.lastReportedAt).toLocaleDateString(i18n.language || 'en', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
    const older = topic.older ? ` · ${copy('Older report')}${olderDate ? ` · ${olderDate}` : ''}` : '';
    return <Text numberOfLines={4} style={[styles.word, styles.wordFull, { color: theme.text }, selectedTopic === topic.label && styles.wordSelected]}>{spoken(topic.label)}{older ? <Text style={styles.older}>{older}</Text> : null}</Text>;
  };
  const fillOf = (section: ReviewTileKey, topic: ReviewTopic) => <View pointerEvents="none" style={[styles.fill, { width: width(topic) as any, backgroundColor: fillTint[toneOf(section, topic)] }]} />;
  const content = (section: ReviewTileKey, topic: ReviewTopic, title: string | null) => <>
    {title ? <Text numberOfLines={2} style={[styles.wlabel, { color: labelColor(section) }]}>{copy(title)}</Text> : null}
    {topic.tone === 'concern' && mark}
    {wordOf(topic)}
    <Text style={[styles.count, { color: theme.text }]}>{topic.count}</Text>
  </>;

  // Full: the row selects its word; a separate chevron opens the section's other words.
  const fullRow = (section: ReviewTileKey, topic: ReviewTopic, title: string | null, rest: number, open: boolean, indent = false) => {
    const selected = selectedTopic === topic.label;
    return <View key={topic.slug || topic.label} style={[styles.wrow, styles.wrowShell, { backgroundColor: trackColor }]}>
      {fillOf(section, topic)}
      {onSelect
        ? <Pressable accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={selectLabel(topic)} onPress={() => onSelect(section, topic)} style={[styles.wsel, indent && styles.wselIndent]}>{content(section, topic, title)}</Pressable>
        : <View style={[styles.wsel, indent && styles.wselIndent]}>{content(section, topic, title)}</View>}
      {rest > 0 ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={copy(open ? 'Show less' : 'Show all')} onPress={() => toggle(section)} style={styles.wtoggle}><Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={theme.textSecondary} /></Pressable> : <View style={indent ? styles.wtoggle : undefined} />}
    </View>;
  };

  return <View accessibilityLabel={copy('Recent reviews')}>
    <View style={styles.evidenceLine}>
      <Text style={[styles.evidenceFull, { color: theme.text }]}>{evidenceLine}</Text>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: about }} onPress={() => setAbout(value => !value)} style={styles.about}>
        <View style={[styles.info, { borderColor: theme.textSecondary }]}><Text style={[styles.infoText, muted]}>i</Text></View>
        <Text style={[styles.aboutText, muted]}>{copy('About these numbers')}</Text>
      </Pressable>
    </View>
    {about && <Text style={[styles.note, muted, { marginBottom: 10 }]}>{copy('Numbers count people, not repeat taps. A person can mention more than one topic.')}{showBars ? ` ${copy('Bars show how many of the {{count}} people mentioned it').replace('{{count}}', String(count))}.` : ''}{onSelect ? ` ${copy('Choose a topic to see experiences.')}` : ''}</Text>}
    {sections.map(section => {
      const open = expanded.includes(section.key);
      const [top, ...rest] = section.topics;
      return <View key={section.key} testID={`review-section-${section.key}`} style={{ marginTop: 6 }}>
        {top
          ? fullRow(section.key, top, section.title, rest.length, open)
          : <View style={[styles.wrow, { backgroundColor: trackColor }]}><Text numberOfLines={2} style={[styles.wlabel, { color: labelColor(section.key) }]}>{copy(section.title)}</Text><Text style={[styles.note, muted, { flex: 1 }]}>{emptyText(section.key)}</Text></View>}
        {open && rest.length > 0 && <View style={{ gap: 3, paddingTop: 3 }}>{rest.map(topic => fullRow(section.key, topic, null, 0, false, true))}</View>}
      </View>;
    })}
    {!!summary.practical?.length && <View style={styles.section}>
      <View style={styles.labelRow}><View style={[styles.dot, { backgroundColor: theme.textSecondary }]} /><Text style={[styles.label, muted]}>{copy('Good to know')}</Text></View>
      <View style={styles.chips}>{summary.practical.map(item => <View key={item.label} style={[styles.chip, { backgroundColor: theme.surface, borderColor: theme.border }]}><Text style={[styles.chipText, muted]}>{spoken(item.label)} <Text style={{ fontWeight: '800' }}>{item.count}</Text></Text></View>)}</View>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  note: { fontSize: 15, lineHeight: 21 },
  evidenceLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 4 },
  evidenceFull: { fontSize: 16, lineHeight: 22, fontWeight: '600', flexShrink: 1 },
  about: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 2 },
  aboutText: { fontSize: 14, fontWeight: '600' },
  info: { width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  infoText: { fontSize: 10, fontWeight: '800', fontStyle: 'italic', lineHeight: 12 },
  section: { paddingTop: 12, paddingBottom: 4 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 6 },
  label: { fontSize: 15, lineHeight: 20, fontWeight: '700' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  wrow: { position: 'relative', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingVertical: 6, paddingHorizontal: 11, borderRadius: 8, overflow: 'hidden' },
  wrowShell: { paddingVertical: 0, paddingHorizontal: 0 },
  wrowIndent: { paddingLeft: 23, minHeight: 36 },
  wsel: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingVertical: 6, paddingHorizontal: 11 },
  wselIndent: { paddingLeft: 23, minHeight: 36 },
  wtoggle: { width: 44, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, borderTopLeftRadius: 8, borderBottomLeftRadius: 8, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  wlabel: { fontSize: 13, lineHeight: 17, fontWeight: '600', flexShrink: 0, maxWidth: '38%' },
  word: { flex: 1, fontSize: 14, lineHeight: 18, fontWeight: '600' },
  wordFull: { fontSize: 16, lineHeight: 21 },
  wordSelected: { textDecorationLine: 'underline' },
  older: { fontSize: 13, fontWeight: '600' },
  count: { fontSize: 16, lineHeight: 21, fontWeight: '600', fontVariant: ['tabular-nums'] },
  mark: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#F5A623', alignItems: 'center', justifyContent: 'center' },
  markText: { color: '#17013A', fontSize: 9.5, fontWeight: '900', lineHeight: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingVertical: 4 },
  chip: { paddingVertical: 6, paddingHorizontal: 11, borderWidth: 1, borderRadius: 20 },
  chipText: { fontSize: 15, fontWeight: '600' },
});
