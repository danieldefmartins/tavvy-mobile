import React from 'react';
import AuthScreen from '../components/auth/AuthScreen';
export default function SignUpScreen({ navigation, route }: any) { return <AuthScreen start="signup" navigation={navigation} route={route} />; }
