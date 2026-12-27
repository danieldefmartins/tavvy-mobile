/** The first screen after making an account. One look, then straight in. */
import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Main, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useReleaseCopy } from '../hooks/useReleaseCopy';

export default function WelcomeOnboardingScreen({ navigation }: any) {
  const copy = useReleaseCopy(), c = useStepColors();
  // Take this screen off its stack first, so it does not come back later.
  const leave = () => { if (navigation.getState()?.index > 0) navigation.popToTop(); navigation.navigate('Home', { screen: 'HomeMain' }); };
  const line = (icon: any, title: string, detail: string) => <View style={{ flexDirection: 'row', gap: 14, backgroundColor: c.panel, borderRadius: 18, padding: 18, marginBottom: 9 }}><Ionicons name={icon} size={24} color={c.link} /><View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17, lineHeight: 23, fontWeight: '700' }}>{title}</Text><Text style={{ color: c.muted, fontSize: 16, lineHeight: 23, marginTop: 3 }}>{detail}</Text></View></View>;
  return <StepScreen step={0} of={0} onClose={leave}>
    <Title>{copy('Welcome to Tavvy')}</Title>
    {line('chatbubble-outline', copy('See what people say'), copy('No stars. Just what was good, how it feels and what to know before you go.'))}
    {line('hand-left-outline', copy('Say how it was'), copy('A few taps are enough. You do not have to write anything.'))}
    {line('person-outline', copy('Find help and share your card'), copy('Ask local pros for a price, or make your own digital card.'))}
    <Main text={copy('Find a place')} onPress={leave} />
  </StepScreen>;
}
