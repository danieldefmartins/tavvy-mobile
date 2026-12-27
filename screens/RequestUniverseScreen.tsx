/** Ask for a new Universe: a big place with many places inside. It goes to our team by email. */
import React, { useState } from 'react';
import { Linking } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Done, Field, Hint, Main, Note, Quiet, StepScreen, Title } from '../components/steps/StepScreen';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { SUPPORT_EMAIL } from '../lib/helpTopics';

export default function RequestUniverseScreen() {
  const navigation = useNavigation(), copy = useReleaseCopy(), back = () => navigation.goBack();
  const [name, setName] = useState(''), [inside, setInside] = useState(''), [why, setWhy] = useState(''), [opened, setOpened] = useState(false), [problem, setProblem] = useState('');
  const send = async () => {
    setProblem('');
    // Our team reads English, so the labels in the email stay in English.
    const text = [`Universe: ${name.trim()}`, inside.trim() && `Places inside: ${inside.trim()}`, why.trim() && `Why: ${why.trim()}`].filter(Boolean).join('\n\n');
    try { await Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`New Universe: ${name.trim()}`)}&body=${encodeURIComponent(text)}`); setOpened(true); }
    catch { setProblem('No email app is set up. Write to support@tavvy.com.'); }
  };
  if (opened) return <StepScreen step={0} of={0} scrollKey="sent" onBack={() => setOpened(false)}><Done title={copy('One last tap')} detail={copy('We wrote the email for you. Press send in your email app and it goes to our team.')} button={copy('Done')} onPress={back} /><Quiet text={copy('Open the email again')} onPress={() => void send()} />{!!problem && <Note>{copy(problem)}</Note>}</StepScreen>;
  return <StepScreen step={0} of={0} scrollKey="ask" onBack={back}>
    <Title>{copy('Ask for a new Universe')}</Title><Hint>{copy('A Universe is one big place with many places inside, like a theme park or an airport.')}</Hint>
    <Field style={{ marginTop: 18 }} accessibilityLabel={copy('What is it called?')} placeholder={copy('What is it called?')} maxLength={120} value={name} onChangeText={setName} />
    <Field label={copy('What is inside? (optional)')} placeholder={copy('Rides, restaurants, shops…')} maxLength={300} value={inside} onChangeText={setInside} />
    <Field label={copy('Why should we add it? (optional)')} multiline maxLength={1000} value={why} onChangeText={setWhy} />
    {!!problem && <Note>{copy(problem)}</Note>}<Main text={copy('Write the email')} disabled={!name.trim()} onPress={() => void send()} />
  </StepScreen>;
}
