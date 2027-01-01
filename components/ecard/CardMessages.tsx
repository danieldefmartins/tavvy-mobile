/** Everything people sent through one card: conversations, contact-form messages and public questions. */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Linking, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabaseClient';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { timeAgo } from '../../lib/timeAgo';
import ContentSafetyActions from '../ContentSafetyActions';
import ECardSheet from './ECardSheet';
import { ecardColors } from './shared-theme';

type Box = 'primary' | 'form' | 'questions' | 'spam';
interface Thread { id: string; folder: string; unreadCount: number; lastMessagePreview: string; lastMessageAt: string; sender: { id: string; name: string; avatar: string | null } }
interface Message { id: string; content: string; isMine: boolean; createdAt: string }
interface FormMessage { id: string; values: Record<string, unknown>; sentAt: string }
interface Question { id: string; questionText: string; createdAt: string; submitter: { name: string } }

async function call(path: string, init: { method?: string; body?: unknown } = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('signed out');
  const res = await fetch(`https://tavvy.com${path}`, { method: init.method || 'GET', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, ...(init.body ? { body: JSON.stringify(init.body) } : {}) });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.success === false) throw new Error('unavailable');
  return data;
}
export const answers = (message: { values: Record<string, unknown> }) => Object.entries(message.values || {}).filter(([key, value]) => typeof value === 'string' && value.trim() && !['source', 'cardSlug', 'cardOwnerName', 'submittedAt'].includes(key)) as [string, string][];
/** A tap on an email or phone number starts the reply. */
const replyTo = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? `mailto:${value}` : /^\+?[\d\s().-]{7,20}$/.test(value) ? `tel:${value.replace(/[^\d+]/g, '')}` : '';

export default function CardMessages({ cardId, isDark, civic }: { cardId: string; isDark: boolean; civic?: boolean }) {
  const copy = useReleaseCopy(), c = ecardColors(isDark), { i18n } = useTranslation(), locale = i18n.resolvedLanguage || i18n.language || 'en';
  const [box, setBox] = useState<Box>('primary');
  const [threads, setThreads] = useState<Thread[]>([]), [forms, setForms] = useState<FormMessage[]>([]), [questions, setQuestions] = useState<Question[]>([]);
  const [unread, setUnread] = useState(0), [spam, setSpam] = useState(0), [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [open, setOpen] = useState<Thread | null>(null), [messages, setMessages] = useState<Message[]>([]), [chat, setChat] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reply, setReply] = useState(''), [answer, setAnswer] = useState<Record<string, string>>({}), [busy, setBusy] = useState(''), [problem, setProblem] = useState('');
  const latest = useRef(0), openId = useRef(''), lines = useRef<ScrollView>(null);

  const load = useCallback(async (which: Box) => {
    const request = ++latest.current; setState('loading'); setProblem('');
    try {
      if (which === 'form') { const data = await call(`/api/ecard/form?cardId=${cardId}`); if (request === latest.current) setForms(data.messages || []); }
      else if (which === 'questions') { const data = await call(`/api/civic/pending-questions?cardId=${cardId}`); if (request === latest.current) setQuestions(data.questions || []); }
      else { const data = await call(`/api/ecard-messaging/threads?cardId=${cardId}&folder=${which}`); if (request === latest.current) { setThreads(data.threads || []); setUnread(data.counts?.primaryUnread || 0); setSpam(data.counts?.spam || 0); } }
      if (request === latest.current) setState('ready');
    } catch { if (request === latest.current) setState('error'); }
  }, [cardId]);
  useEffect(() => { void load(box); }, [box, load]);

  const openThread = async (thread: Thread) => {
    openId.current = thread.id; setOpen(thread); setMessages([]); setReply(''); setProblem(''); setChat('loading');
    try {
      const data = await call(`/api/ecard-messaging/messages?threadId=${thread.id}`);
      if (openId.current !== thread.id) return;
      setMessages(data.messages || []); setChat('ready');
      setThreads(all => all.map(item => item.id === thread.id ? { ...item, unreadCount: 0 } : item));
      if (thread.folder === 'primary') setUnread(count => Math.max(0, count - thread.unreadCount));
    } catch { if (openId.current === thread.id) setChat('error'); }
  };
  const send = async () => {
    const content = reply.trim();
    if (!open || !content || busy) return;
    setBusy('reply'); setProblem('');
    try {
      const { message } = await call('/api/ecard-messaging/messages', { method: 'POST', body: { threadId: open.id, content } });
      setMessages(all => [...all, { id: message.id, content: message.content, isMine: true, createdAt: message.createdAt }]); setReply('');
      setThreads(all => all.map(item => item.id === open.id ? { ...item, lastMessagePreview: content, lastMessageAt: message.createdAt } : item));
    } catch { setProblem('Your reply was not sent. It is still here, so please try again.'); }
    finally { setBusy(''); }
  };
  const moveSpam = async () => {
    if (!open || busy) return;
    setBusy('spam'); setProblem('');
    try { await call('/api/ecard-messaging/spam', { method: open.folder === 'primary' ? 'POST' : 'DELETE', body: { threadId: open.id } }); setOpen(null); void load(box); }
    catch { setProblem('That did not work. Please try again.'); }
    finally { setBusy(''); }
  };
  const decide = async (question: Question, action: 'approve' | 'reject') => {
    if (busy) return;
    const answerText = answer[question.id]?.trim();
    setBusy(question.id); setProblem('');
    try { await call('/api/civic/moderate-question', { method: 'POST', body: action === 'approve' && answerText ? { questionId: question.id, action: 'answer', answerText } : { questionId: question.id, action } }); setQuestions(all => all.filter(item => item.id !== question.id)); }
    catch { setProblem('That did not work. Please try again.'); }
    finally { setBusy(''); }
  };

  const boxes: [Box, string][] = [['primary', 'Chats'], ['form', 'Contact form'], ...(civic ? [['questions', 'Questions'] as [Box, string]] : []), ...(spam > 0 || box === 'spam' ? [['spam', 'Spam'] as [Box, string]] : [])];
  const empty = { primary: 'No messages yet. When someone taps Message on your card, it lands here.', form: 'Nothing yet. Messages from the contact form on your card land here.', questions: 'No questions waiting for you.', spam: 'No spam.' }[box];
  const count = box === 'form' ? forms.length : box === 'questions' ? questions.length : threads.length;
  const button = (label: string, action: () => void, main = false) => <TouchableOpacity accessibilityRole="button" disabled={!!busy} onPress={action} style={[styles.button, { backgroundColor: main ? c.accent : c.soft, opacity: busy ? 0.5 : 1 }]}><Text style={[styles.buttonText, { color: main ? '#FFFFFF' : c.text }]}>{copy(label)}</Text></TouchableOpacity>;
  const note = (text: string, retry?: () => void) => <View accessibilityRole={retry ? 'alert' : undefined} style={[styles.box, { backgroundColor: c.panel }]}><Text style={[styles.note, { color: retry ? c.bad : c.muted }]}>{copy(text)}</Text>{retry && button('Try again', retry)}</View>;
  return <View>
    <Text accessibilityRole="header" style={[styles.heading, { color: c.text }]}>{copy('Messages')}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsRoot} contentContainerStyle={styles.tabs}>{boxes.map(([id, label]) => <TouchableOpacity key={id} accessibilityRole="tab" accessibilityState={{ selected: box === id }} onPress={() => setBox(id)} style={[styles.tab, { backgroundColor: box === id ? c.text : c.panel }]}><Text style={{ color: box === id ? c.panel : c.text, fontSize: 15, fontWeight: '600' }}>{copy(label)}</Text>{id === 'primary' && unread > 0 && <View style={[styles.count, { backgroundColor: c.accent }]}><Text style={styles.countText}>{unread}</Text></View>}</TouchableOpacity>)}</ScrollView>
    {!!problem && !open && <Text accessibilityRole="alert" style={[styles.problem, { color: c.bad }]}>{copy(problem)}</Text>}
    {state === 'loading' ? note('Loading…') : state === 'error' ? note('Your messages could not load. Check your connection and try again.', () => void load(box)) : !count ? note(empty)
      : <View style={styles.list}>
        {box === 'form' && forms.map(message => <View key={message.id} style={[styles.box, { backgroundColor: c.panel }]}><Text style={[styles.time, { color: c.muted }]}>{timeAgo(message.sentAt, locale)}</Text>
          {answers(message).map(([label, value]) => { const target = replyTo(value), name = label.replace(/_/g, ' '); return <View key={label} style={styles.answer}><Text style={[styles.time, { color: c.muted }]}>{name.charAt(0).toUpperCase() + name.slice(1)}</Text><Text selectable accessibilityRole={target ? 'link' : undefined} onPress={target ? () => void Linking.openURL(target).catch(() => setProblem('That did not work. Please try again.')) : undefined} style={[styles.value, { color: target ? c.link : c.text }]}>{value}</Text></View>; })}</View>)}
        {box === 'questions' && questions.map(question => <View key={question.id} style={[styles.box, { backgroundColor: c.panel }]}><Text style={[styles.time, { color: c.muted }]}>{question.submitter?.name} · {timeAgo(question.createdAt, locale)}</Text><Text style={[styles.value, { color: c.text, marginVertical: 10 }]}>{question.questionText}</Text>
          <TextInput accessibilityLabel={copy('Your answer (optional)')} placeholder={copy('Your answer (optional)')} placeholderTextColor={c.muted} value={answer[question.id] || ''} onChangeText={text => setAnswer(all => ({ ...all, [question.id]: text }))} style={[styles.input, { backgroundColor: c.soft, color: c.text }]} />
          <View style={styles.pair}>{button('Decline', () => void decide(question, 'reject'))}{button(answer[question.id]?.trim() ? 'Publish answer' : 'Show on card', () => void decide(question, 'approve'), true)}</View></View>)}
        {(box === 'primary' || box === 'spam') && threads.map(thread => <TouchableOpacity key={thread.id} accessibilityRole="button" onPress={() => void openThread(thread)} style={[styles.thread, { backgroundColor: c.panel }]}><View style={[styles.face, { backgroundColor: c.soft }]}>{thread.sender.avatar ? <Image source={{ uri: thread.sender.avatar }} style={styles.faceImage} /> : <Text style={{ color: c.text, fontSize: 19, fontWeight: '700' }}>{(thread.sender.name || '?')[0].toUpperCase()}</Text>}</View>
          <View style={styles.line}><Text numberOfLines={1} style={[styles.sender, { color: c.text }]}>{thread.sender.name}</Text><Text numberOfLines={1} style={{ color: c.muted, fontSize: 15 }}>{thread.lastMessagePreview}</Text></View>
          <View style={styles.when}><Text style={[styles.time, { color: c.muted }]}>{timeAgo(thread.lastMessageAt, locale)}</Text>{thread.unreadCount > 0 && <View style={[styles.count, { backgroundColor: c.accent }]}><Text style={styles.countText}>{thread.unreadCount}</Text></View>}</View></TouchableOpacity>)}
      </View>}
    {open && <ECardSheet title={open.sender.name} isDark={isDark} scroll={false} onClose={() => { openId.current = ''; setOpen(null); }}>
      <ScrollView ref={lines} style={styles.lines} contentContainerStyle={styles.linesContent} onContentSizeChange={() => lines.current?.scrollToEnd({ animated: false })} keyboardShouldPersistTaps="handled">
        {chat === 'loading' ? <Text style={[styles.note, { color: c.muted }]}>{copy('Loading…')}</Text> : chat === 'error' ? <><Text accessibilityRole="alert" style={[styles.note, { color: c.bad }]}>{copy('This conversation could not load.')}</Text>{button('Try again', () => void openThread(open))}</>
          : messages.map(message => <View key={message.id} style={[styles.bubbleRow, message.isMine && styles.mine]}><View style={[styles.bubble, { backgroundColor: message.isMine ? c.accent : c.soft }]}><Text selectable style={{ color: message.isMine ? '#FFFFFF' : c.text, fontSize: 16, lineHeight: 22 }}>{message.content}</Text></View><Text style={[styles.time, { color: c.muted, paddingHorizontal: 6 }]}>{timeAgo(message.createdAt, locale)}</Text></View>)}
      </ScrollView>
      {!!problem && <Text accessibilityRole="alert" style={[styles.problem, { color: c.bad }]}>{copy(problem)}</Text>}
      <View style={styles.composer}><TextInput multiline maxLength={2000} value={reply} onChangeText={setReply} accessibilityLabel={copy('Write a reply')} placeholder={copy('Write a reply')} placeholderTextColor={c.muted} style={[styles.input, styles.replyInput, { backgroundColor: c.soft, color: c.text }]} />
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Send')} disabled={!reply.trim() || !!busy || chat !== 'ready'} onPress={() => void send()} style={[styles.send, { backgroundColor: c.accent, opacity: !reply.trim() || busy || chat !== 'ready' ? 0.45 : 1 }]}><Ionicons name="arrow-up" size={22} color="#FFFFFF" /></TouchableOpacity></View>
      <View style={styles.more}><TouchableOpacity accessibilityRole="button" disabled={!!busy} onPress={() => void moveSpam()} style={styles.spam}><Text style={{ color: c.muted, fontSize: 15 }}>{copy(open.folder === 'primary' ? 'This is spam' : 'Not spam')}</Text></TouchableOpacity>
        <ContentSafetyActions key={open.id} kind="ecard_chat" contentId={open.id} onChanged={() => open.folder === 'primary' ? void moveSpam() : setOpen(null)} trigger={show => <TouchableOpacity accessibilityRole="button" onPress={show} style={styles.spam}><Text style={{ color: c.muted, fontSize: 15 }}>{copy('Report or block')}</Text></TouchableOpacity>} /></View>
    </ECardSheet>}
  </View>;
}
const styles = StyleSheet.create({
  heading: { fontSize: 21, fontWeight: '700', letterSpacing: -0.4, marginBottom: 14 }, tabsRoot: { marginHorizontal: -20, flexGrow: 0 }, tabs: { gap: 8, paddingHorizontal: 20, paddingBottom: 16 }, tab: { minHeight: 44, borderRadius: 22, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 8 },
  count: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' }, countText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' }, problem: { fontSize: 15, lineHeight: 21, marginBottom: 12 }, list: { gap: 10 },
  box: { borderRadius: 22, padding: 18, gap: 4 }, note: { fontSize: 16, lineHeight: 23, marginBottom: 4 }, time: { fontSize: 13 }, answer: { marginTop: 8, gap: 2 }, value: { fontSize: 16.5, lineHeight: 23 }, input: { minHeight: 48, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16 },
  pair: { flexDirection: 'row', gap: 10, marginTop: 12 }, button: { flexGrow: 1, minHeight: 46, borderRadius: 14, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' }, buttonText: { fontSize: 16, fontWeight: '600' },
  thread: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 15 }, face: { width: 50, height: 50, borderRadius: 17, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, faceImage: { width: 50, height: 50 }, line: { flex: 1, minWidth: 0, gap: 2 }, sender: { fontSize: 17, fontWeight: '700' }, when: { alignItems: 'flex-end', gap: 6 },
  lines: { maxHeight: 380, minHeight: 160, marginBottom: 14 }, linesContent: { gap: 12 }, bubbleRow: { maxWidth: '82%', alignSelf: 'flex-start', gap: 4 }, mine: { alignSelf: 'flex-end', alignItems: 'flex-end' }, bubble: { borderRadius: 20, paddingHorizontal: 15, paddingVertical: 11 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 }, replyInput: { flex: 1, maxHeight: 130 }, send: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }, more: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 28 }, spam: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
