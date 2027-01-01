/** Conversations with pros (or, for a pro, with customers). Same as the website. */
import React, { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { KeyboardAvoidingView } from '../components/KeyboardSpace';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Chip, Chips, Field, Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { useTavvyChat } from '../hooks/useTavvyChat';
import { chatProblem, shortWhen } from '../lib/chatProblem';
import { blockConversation } from '../lib/tavvyChat';
import i18n from '../i18n';

export default function ProsMessagesScreen() {
  const navigation = useNavigation<any>(), route = useRoute<any>(), { conversationId, leadId } = route.params || {}, copy = useReleaseCopy(), c = useStepColors(), insets = useSafeAreaInsets(), locale = i18n.language || 'en', list = useRef<ScrollView>(null);
  const [open, setOpen] = useState<string | undefined>(conversationId), chat = useTavvyChat(open), [draft, setDraft] = useState(''), [text, setText] = useState(''), [block, setBlock] = useState<'' | 'ask' | 'busy' | 'done' | 'failed'>('');
  useEffect(() => { setOpen(conversationId); }, [chat.currentUserId, conversationId]);
  useEffect(() => { setDraft(''); setBlock(''); }, [open, chat.currentUserId]);
  // Coming from a request: go straight to its conversation when there is exactly one.
  const jumped = useRef(false);
  useEffect(() => { if (!leadId || conversationId || open || jumped.current) return; const found = chat.conversations.filter(talk => talk.project_request_id === leadId); if (found.length === 1) { jumped.current = true; setOpen(found[0].id); } }, [leadId, conversationId, open, chat.conversations]);
  type Talk = typeof chat.conversations[number];
  const who = (talk: Talk) => talk.pro_id === chat.currentUserId ? talk.customer_name || copy('Customer') : talk.provider_name || copy('Pro');
  const refresh = () => open ? chat.fetchMessages(open) : chat.fetchConversations();
  const problem = !!chat.error && <><Note>{copy(chatProblem(chat.error))}</Note><Quiet text={copy('Refresh')} onPress={() => void refresh()} /></>;
  if (chat.authLoading) return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}><Hint>{copy('Loading…')}</Hint></StepScreen>;
  if (!chat.currentUserId) return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}><Title>{copy('Talk to your pros in one place')}</Title><Main text={copy('Sign in')} onPress={() => navigation.navigate('Login', { returnTo: route.name, returnParams: route.params })} /></StepScreen>;
  if (!open) {
    const query = text.trim().toLowerCase(), shown = chat.conversations.filter(talk => `${who(talk)} ${talk.last_message || ''} ${talk.project_description || ''}`.toLowerCase().includes(query));
    return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}><Title>{copy(chat.conversations.length || chat.loading || chat.error ? 'Messages' : 'No messages yet')}</Title>{problem}
      {chat.conversations.length > 6 && <Field accessibilityLabel={copy('Search')} placeholder={copy('Search')} value={text} onChangeText={setText} />}
      {!chat.conversations.length && !chat.error && (chat.loading ? <Hint>{copy('Loading…')}</Hint> : <><Hint>{copy('Ask a pro for help and the conversation will be here.')}</Hint><Main text={copy('Find a pro')} onPress={() => navigation.navigate('Pros', { screen: 'ProsHome' })} /></>)}
      {shown.map(talk => <TouchableOpacity key={talk.id} accessibilityRole="button" onPress={() => setOpen(talk.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, borderRadius: 18, backgroundColor: c.panel, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 9 }}><View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.link, fontSize: 18, fontWeight: '700' }}>{who(talk).trim().charAt(0).toUpperCase()}</Text></View><View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}><Text style={{ flex: 1, color: c.text, fontSize: 17, fontWeight: '700' }}>{who(talk)}</Text><Text style={{ color: c.muted, fontSize: 14 }}>{shortWhen(talk.updated_at, locale)}</Text></View><Text numberOfLines={2} style={{ color: c.muted, fontSize: 15, lineHeight: 20, marginTop: 2 }}>{talk.last_message || talk.project_description || copy('Say hello')}</Text></View></TouchableOpacity>)}
      {!!query && !shown.length && <Note>{copy('Nothing matches that. Try another word.')}</Note>}
    </StepScreen>;
  }
  const current = chat.conversations.find(talk => talk.id === open), back = () => conversationId ? navigation.goBack() : setOpen(undefined);
  const send = async () => { if (chat.sending || !draft.trim()) return; const words = draft; try { await chat.sendMessage(open, words); setDraft(now => now === words ? '' : now); } catch { /* the hook shows why and the draft stays */ } };
  const stop = async () => { if (!chat.currentUserId) return; setBlock('busy'); try { await blockConversation(open, chat.currentUserId); setBlock('done'); } catch { setBlock('failed'); } };
  const round = { width: 44, height: 44, borderRadius: 22, backgroundColor: c.panel, alignItems: 'center' as const, justifyContent: 'center' as const };
  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior="padding">
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 10 }}><TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Back')} onPress={back} style={round}><Ionicons name="chevron-back" size={22} color={c.text} /></TouchableOpacity><Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, color: c.text, fontSize: 19, fontWeight: '700' }}>{current ? who(current) : copy('Conversation')}</Text>{!!current && block !== 'done' && <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Block this person')} onPress={() => setBlock(block === 'ask' ? '' : 'ask')} style={round}><Ionicons name="ban-outline" size={20} color={c.text} /></TouchableOpacity>}</View>
    <ScrollView ref={list} onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 16 }} keyboardShouldPersistTaps="handled">
      {!!current?.project_description && <Hint>{current.project_description}</Hint>}
      {chat.messages.map(message => { const mine = message.sender_id === chat.currentUserId; return <View key={message.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', marginTop: 10 }}><View style={{ borderRadius: 20, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: mine ? c.accent : c.panel, ...(mine ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 }) }}><Text selectable style={{ color: mine ? '#fff' : c.text, fontSize: 17, lineHeight: 23 }}>{message.content}</Text></View><Text style={{ color: c.muted, fontSize: 13, marginTop: 4, marginHorizontal: 12, textAlign: mine ? 'right' : 'left' }}>{shortWhen(message.created_at, locale)}</Text></View>; })}
      {!chat.messages.length && !chat.error && <Hint>{copy(chat.loading ? 'Loading…' : 'Nothing here yet. Say hello.')}</Hint>}
      {problem}
      {(block === 'ask' || block === 'busy') && <><Note>{copy('They will not be able to message you.')}</Note><View style={{ height: 12 }} /><Chips><Chip on text={copy('Block')} onPress={() => { if (block === 'ask') void stop(); }} /><Chip text={copy('Cancel')} onPress={() => setBlock('')} /></Chips></>}
      {block === 'failed' && <><Note>{copy('That did not save. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => void stop()} /></>}
      {block === 'done' && <Note>{copy('Blocked. You will not get messages from them.')}</Note>}
    </ScrollView>
    {block !== 'done' && <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginHorizontal: 16, marginBottom: insets.bottom + 10, padding: 6, borderRadius: 27, backgroundColor: c.panel }}><TextInput multiline accessibilityLabel={copy('Message')} placeholder={copy('Message')} placeholderTextColor={c.muted} value={draft} maxLength={5000} onChangeText={setDraft} style={{ flex: 1, maxHeight: 140, minHeight: 44, color: c.text, fontSize: 17, lineHeight: 22, paddingHorizontal: 12, paddingTop: 11, paddingBottom: 11 }} /><TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Send')} accessibilityState={{ disabled: chat.sending || !draft.trim() }} disabled={chat.sending || !draft.trim()} onPress={() => void send()} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.accent, opacity: chat.sending || !draft.trim() ? 0.4 : 1, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="arrow-up" size={22} color="#fff" /></TouchableOpacity></View>}
  </KeyboardAvoidingView>;
}
