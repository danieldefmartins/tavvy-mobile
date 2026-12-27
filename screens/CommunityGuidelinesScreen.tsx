/** Community rules, in plain words. */
import React from 'react';
import { Text, View } from 'react-native';
import { Heading, Main, StepScreen, Title, useStepColors } from '../components/steps/StepScreen';
import { useReleaseCopy } from '../hooks/useReleaseCopy';

export default function CommunityGuidelinesScreen({ navigation }: any) {
  const copy = useReleaseCopy(), c = useStepColors(), text = { color: c.text, fontSize: 17, lineHeight: 25 } as const;
  const rules = [
    [copy('Be honest'), copy('Say what really happened to you. It helps the next person choose.')],
    [copy('Be respectful'), copy('Be kind to other people and to business owners. No insults, threats or bullying.')],
    [copy('Review real visits'), copy('Only review places you have been to yourself.')],
    [copy('Share photos of the place'), copy('Use your own photos. Nothing rude, hurtful or copied from someone else.')],
    [copy('Keep private things private'), copy('Do not post phone numbers, home addresses or other personal details, yours or anyone else’s.')],
    [copy('No ads and no fake reviews'), copy('Do not post ads or spam. Do not give or take money or gifts for a review.')],
    [copy('Tell us when something is wrong'), copy('Use the report button when you see something that breaks these rules. We check what you send.')],
  ];
  return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}>
    <Title>{copy('Community rules')}</Title>
    <Text style={[text, { marginTop: -8, marginBottom: 20 }]}>{copy('Tavvy works when people can trust each other. These rules are for everyone.')}</Text>
    {rules.map(([title, detail]) => <View key={title} style={{ backgroundColor: c.panel, borderRadius: 18, padding: 18, marginBottom: 9 }}><Text accessibilityRole="header" style={{ color: c.text, fontSize: 17, lineHeight: 23, fontWeight: '700' }}>{title}</Text><Text style={{ color: c.muted, fontSize: 16, lineHeight: 23, marginTop: 4 }}>{detail}</Text></View>)}
    <Heading>{copy('If someone breaks the rules')}</Heading>
    <Text style={text}>{copy('We can remove what they posted, pause their account or close it for good. It depends on how serious it is and how often it happens.')}</Text>
    <Main text={copy('Get help')} onPress={() => navigation.navigate('HelpSupport')} />
  </StepScreen>;
}
