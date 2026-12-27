/** Kept for older links: whole cities cannot be reviewed yet, only the places in them. */
import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { Hint, Main, StepScreen, Title } from '../components/steps/StepScreen';
import { useReleaseCopy } from '../hooks/useReleaseCopy';

export default function RateCityScreen() {
  const navigation = useNavigation<any>(), copy = useReleaseCopy();
  return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}><Title>{copy('You cannot review a whole city yet')}</Title><Hint>{copy('You can review the places in it. Pick a city, open a place and tell people how it was.')}</Hint><Main text={copy('Find a city')} onPress={() => navigation.navigate('CitiesBrowse')} /></StepScreen>;
}
