import React from 'react';
import AuthScreen from '../components/auth/AuthScreen';
export default function LoginScreen({ navigation, route }: any) { return <AuthScreen start={route?.params?.mode === 'password' ? 'password' : 'signin'} navigation={navigation} route={route} />; }
