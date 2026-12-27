/** Plan a day out: name it, pick the stops in order, share it. Same as the website. */
import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Chip, Chips, Field, Heading, Hint, Main, Note, Quiet, Title, useStepColors } from './steps/StepScreen';
import { useAuth } from '../contexts/AuthContext';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { supabase } from '../lib/supabaseClient';
import { useExperienceEditor } from '../lib/useExperienceEditor';

const LONG: [string, string][] = [['120', 'A couple of hours'], ['240', 'Half a day'], ['480', 'A full day'], ['2880', 'A weekend']];
export default function ExperiencePathEditor({ pathId, onSaved, onCancel, onSignIn }: { pathId: string; onSaved: (id: string) => void; onCancel: () => void; onSignIn: () => void }) {
  const copy = useReleaseCopy(), c = useStepColors(), { user } = useAuth(), editor = useExperienceEditor(supabase, pathId, user?.id), { draft, setDraft } = editor, stops = draft.stops;
  const [noting, setNoting] = useState<number | null>(null), [about, setAbout] = useState(false);
  if (!user) return <><Title>{copy('Plan a day out')}</Title><Hint>{copy('Pick a few places, put them in order and share them with friends. Sign in so we can save it for you.')}</Hint><Main text={copy('Sign in')} onPress={onSignIn} /></>;
  if (editor.loading) return <Hint>{copy('Loading…')}</Hint>;
  if (editor.loadError) return <><Note>{copy(editor.loadError)}</Note><Main text={copy('Try again')} onPress={editor.retry} /></>;
  const save = async (publish: boolean) => { const id = await editor.save(publish); if (id) onSaved(id); };
  const tool = (icon: any, label: string, off: boolean, press: () => void) => <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy(label)} accessibilityState={{ disabled: off }} disabled={off} onPress={() => { setNoting(null); press(); }} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1 }}><Ionicons name={icon} size={20} color={c.muted} /></TouchableOpacity>;
  return <><Title>{copy(pathId === 'new' ? 'Plan a day out' : 'Change your plan')}</Title>
    <Field label={copy('Name it')} placeholder={copy('Sunday with the kids')} maxLength={200} value={draft.title} onChangeText={title => setDraft({ ...draft, title })} />
    <Heading>{copy('Stops, in order')}</Heading>
    {stops.map((stop, index) => <View key={`${stop.place_id}-${index}`} style={{ backgroundColor: c.panel, borderRadius: 18, paddingVertical: 8, paddingLeft: 16, paddingRight: 8, marginBottom: 9 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}><Text style={{ color: c.link, fontSize: 15, fontWeight: '700' }}>{index + 1}</Text></View><Text style={{ flex: 1, color: c.text, fontSize: 17, fontWeight: '600' }}>{stop.name}</Text>
        {tool('arrow-up', 'Move up', !index, () => editor.move(index, -1))}{tool('arrow-down', 'Move down', index === stops.length - 1, () => editor.move(index, 1))}{tool('close', 'Remove', false, () => editor.remove(index))}</View>
      {noting === index || stop.note ? <View style={{ marginTop: 6, marginRight: 8, marginBottom: -8 }}><Field accessibilityLabel={copy('Your tip for this stop')} placeholder={copy('Your tip for this stop')} maxLength={2000} value={stop.note} style={{ backgroundColor: c.bg }} onChangeText={note => { setNoting(index); setDraft({ ...draft, stops: stops.map((item, n) => n === index ? { ...item, note } : item) }); }} /></View>
        : <TouchableOpacity accessibilityRole="button" onPress={() => setNoting(index)} style={{ minHeight: 44, justifyContent: 'center', marginLeft: 40, alignSelf: 'flex-start' }}><Text style={{ color: c.link, fontSize: 15, fontWeight: '700' }}>{copy('Add a tip')}</Text></TouchableOpacity>}</View>)}
    <Field accessibilityLabel={copy('Find a place to add')} placeholder={copy(stops.length ? 'Add another stop' : 'Find a place to add')} value={editor.query} onChangeText={editor.setQuery} autoCorrect={false} />
    {editor.searching ? <Hint>{copy('Searching...')}</Hint> : editor.searchError ? <><Note>{copy(editor.searchError)}</Note><Quiet text={copy('Try again')} onPress={editor.retrySearch} /></>
      : editor.query.trim().length >= 2 && !editor.places.length ? <Hint>{copy('We do not have that one. Try the name and the town.')}</Hint>
      : editor.places.map(place => <TouchableOpacity key={place.id} accessibilityRole="button" disabled={stops.length >= 100} onPress={() => editor.add(place)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58, borderRadius: 18, backgroundColor: c.panel, paddingHorizontal: 18, paddingVertical: 10, marginBottom: 9 }}><View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17 }}>{place.name}</Text>{!!(place.city || place.region) && <Text style={{ color: c.muted, fontSize: 15, marginTop: 2 }}>{[place.city, place.region].filter(Boolean).join(', ')}</Text>}</View><Ionicons name="add" size={22} color={c.link} /></TouchableOpacity>)}
    <Heading>{copy('How long does it take?')}</Heading>
    <Chips>{LONG.map(([minutes, label]) => <Chip key={minutes} text={copy(label)} on={draft.duration_minutes === minutes} onPress={() => setDraft({ ...draft, duration_minutes: draft.duration_minutes === minutes ? '' : minutes })} />)}</Chips>
    <View style={{ marginTop: 22 }}>{about || draft.description ? <Field label={copy('Say something about it')} multiline maxLength={5000} value={draft.description} onChangeText={description => { setAbout(true); setDraft({ ...draft, description }); }} /> : <TouchableOpacity accessibilityRole="button" onPress={() => setAbout(true)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}><Text style={{ color: c.link, fontSize: 16, fontWeight: '600' }}>{copy('Say something about it')}</Text></TouchableOpacity>}</View>
    {!!editor.error && <Note>{copy(editor.error)}</Note>}
    <Main text={copy(editor.saving ? 'Saving…' : 'Save and share')} disabled={editor.saving} onPress={() => void save(true)} /><Quiet text={copy('Save just for me')} onPress={() => void save(false)} /><Quiet text={copy('Cancel')} onPress={onCancel} />
  </>;
}
