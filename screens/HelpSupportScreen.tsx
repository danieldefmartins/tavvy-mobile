/** Help: short answers with a button that takes you there, and one real way to reach us. Same as the website. */
import React, { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import app from '../app.json';
import ToolHeader from '../components/ToolHeader';
import { Heading, Note, Row, Title, useStepColors } from '../components/steps/StepScreen';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { HELP_TOPICS, SUPPORT_EMAIL } from '../lib/helpTopics';

export default function HelpSupportScreen() {
  const c = useStepColors(), copy = useReleaseCopy(), navigation = useNavigation<any>(), [open, setOpen] = useState(''), [problem, setProblem] = useState('');
  const visit = (url: string) => { setProblem(''); void Linking.openURL(url).catch(() => setProblem(url.startsWith('mailto:') ? 'No email app is set up. Write to support@tavvy.com.' : 'This could not be opened on your phone.')); };
  const go = (screen: string) => screen === 'ProsHome' ? navigation.navigate('Pros', { screen }) : navigation.navigate(screen);
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: c.bg }}><ToolHeader title="Help" /><ScrollView contentContainerStyle={s.body}><Title>{copy('How can we help?')}</Title>
    {HELP_TOPICS.map(topic => { const on = open === topic.question; return <View key={topic.question} style={[s.topic, { backgroundColor: c.panel }]}><TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => setOpen(on ? '' : topic.question)} style={s.question}><Text style={{ flex: 1, color: c.text, fontSize: 17, lineHeight: 23, fontWeight: '600' }}>{copy(topic.question)}</Text><Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={18} color={c.muted} /></TouchableOpacity>
      {on && <><Text style={{ color: c.muted, fontSize: 16, lineHeight: 23, paddingBottom: 14 }}>{copy(topic.answer)}</Text>{topic.link && <TouchableOpacity accessibilityRole="button" onPress={() => go(topic.link!.screen)} style={s.go}><Text style={{ color: c.link, fontSize: 16, fontWeight: '700' }}>{copy(topic.link.label)}</Text><Ionicons name="chevron-forward" size={16} color={c.link} /></TouchableOpacity>}</>}</View>; })}
    <Heading>{copy('Still need help?')}</Heading><Row icon="mail-outline" text={copy('Send us an email')} onPress={() => visit(`mailto:${SUPPORT_EMAIL}`)} />{!!problem && <Note>{copy(problem)}</Note>}
    <View style={s.links}>{([['Community rules', () => navigation.navigate('CommunityGuidelines')], ['Privacy', () => visit('https://tavvy.com/privacy')], ['Terms', () => visit('https://tavvy.com/terms')]] as const).map(([label, press]) => <TouchableOpacity key={label} accessibilityRole="link" onPress={press} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: c.muted, fontSize: 15, textDecorationLine: 'underline' }}>{copy(label)}</Text></TouchableOpacity>)}</View>
    <Text style={{ color: c.muted, fontSize: 14 }}>Tavvy {app.expo.version}</Text>
  </ScrollView></SafeAreaView>;
}
const s = StyleSheet.create({ body: { padding: 20, paddingBottom: 110, width: '100%', maxWidth: 640, alignSelf: 'center' }, topic: { borderRadius: 18, paddingHorizontal: 18, marginBottom: 9 }, question: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58, paddingVertical: 8 }, go: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44, marginTop: -10, marginBottom: 8, alignSelf: 'flex-start' }, links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 22, marginTop: 16 } });
