/** One look for getting in: sign in, create an account, forgotten password, choose a new password. Same as the website. */
import React, { useState } from 'react';
import { Image, Linking, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Done, Field, Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from '../steps/StepScreen';
import { useAuth } from '../../contexts/AuthContext';
import { useThemeContext } from '../../contexts/ThemeContext';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { authProblem, MIN_PASSWORD } from '../../lib/authProblem';
import { useEnabledAuthProviders } from '../../lib/authProviders';
import { isTooYoungForAccount } from '../../lib/agePhone';
import { supabase } from '../../lib/supabaseClient';

export type AuthMode = 'signin' | 'signup' | 'forgot' | 'password';
const TITLE: Record<AuthMode, string> = { signin: 'Welcome back', signup: 'Create your account', forgot: 'Forgot your password?', password: 'Choose a new password' };
const BUTTON: Record<AuthMode, [string, string]> = { signin: ['Sign in', 'Signing in…'], signup: ['Create account', 'Creating your account…'], forgot: ['Email me a link', 'Sending…'], password: ['Save new password', 'Saving…'] };
const TOO_YOUNG = 'You need to be 13 or older to have a Tavvy account. You can look around without one.';
const CONFIRM = 'Open the link we emailed you first, then sign in.';

export default function AuthScreen({ start, navigation, route }: { start: AuthMode; navigation: any; route: any }) {
  const copy = useReleaseCopy(), c = useStepColors(), { isDark } = useThemeContext(), { signIn, signUp, signInWithApple, signInWithGoogle, resetPassword } = useAuth(), providers = useEnabledAuthProviders();
  const [mode, setMode] = useState<AuthMode>(start), [name, setName] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState(''), [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), [sent, setSent] = useState(false), [saved, setSaved] = useState(false), [resent, setResent] = useState(false);
  const { returnTo, returnParams, context } = route?.params ?? {}, address = email.trim();
  const turn = (next: AuthMode) => { setMode(next); setProblem(''); setSent(false); setResent(false); setPassword(''); };
  const leave = () => { if (navigation.canGoBack?.() !== false) navigation.goBack(); else navigation.navigate('Home'); };
  // Back to exactly what the person was doing before we asked them to sign in.
  const finish = () => { if (returnTo) navigation.navigate(returnTo, returnParams); else leave(); };
  const run = async (task: () => Promise<void>) => { if (busy) return; setBusy(true); setProblem(''); try { await task(); } catch (error) { console.warn(`[${mode}]`, error); setProblem(authProblem(error)); } finally { setBusy(false); } };
  const submit = () => {
    if (mode !== 'password' && !/^\S+@\S+\.\S+$/.test(address)) { setProblem('Enter your email address.'); return; }
    if (mode === 'signin' && !password) { setProblem('Enter your password.'); return; }
    if ((mode === 'signup' || mode === 'password') && password.length < MIN_PASSWORD) { setProblem('Use at least 8 characters for your password.'); return; }
    void run(async () => {
      if (mode === 'signin') { await signIn(address, password); finish(); }
      else if (mode === 'signup') {
        if (await isTooYoungForAccount()) { setProblem(TOO_YOUNG); return; }
        await signUp(address, password, name.trim());
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) setSent(true); else if (returnTo) navigation.replace(returnTo, returnParams); else if (context === 'restaurant') navigation.replace('ClaimBusiness'); else navigation.replace('WelcomeOnboarding');
      } else if (mode === 'forgot') { await resetPassword(address); setSent(true); }
      else { const { error } = await supabase.auth.updateUser({ password }); if (error) throw error; setPassword(''); setSaved(true); }
    });
  };
  const again = () => void run(async () => { if (mode === 'forgot') await resetPassword(address); else { const { error } = await supabase.auth.resend({ type: 'signup', email: address }); if (error) throw error; } setResent(true); });
  const social = (open: () => Promise<boolean>) => void run(async () => { if (await isTooYoungForAccount()) { setProblem(TOO_YOUNG); return; } if (await open()) finish(); });
  const provider = (icon: any, label: string, open: () => Promise<boolean>) => <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy(label)} disabled={busy} onPress={() => social(open)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 54, borderRadius: 18, backgroundColor: c.panel, marginBottom: 9, opacity: busy ? 0.5 : 1 }}><Ionicons name={icon} size={21} color={c.text} /><Text style={{ color: c.text, fontSize: 17, fontWeight: '600' }}>{copy(label)}</Text></TouchableOpacity>;
  const back = () => mode === 'forgot' || (mode !== start && mode === 'signup') ? turn('signin') : leave();
  const alert = !!problem && <Note>{copy(problem)}</Note>;

  if (sent) return <StepScreen step={0} of={0} onBack={() => turn('signin')}><Done title={copy('Check your email')} detail={`${copy(mode === 'forgot' ? 'If {{email}} has an account, a link to choose a new password is on its way.' : 'We sent a link to {{email}}. Open it to finish.').replace('{{email}}', address)}\n\n${copy('Nothing there? Look in your spam folder.')}`} button={copy('Go to sign in')} onPress={() => turn('signin')} />{alert}<Quiet text={copy(resent ? 'Sent again' : 'Send it again')} onPress={() => { if (!resent) again(); }} /></StepScreen>;
  if (saved) return <StepScreen step={0} of={0} onBack={leave}><Done title={copy('Your new password is saved')} detail={copy('You are signed in.')} button={copy('Done')} onPress={leave} /></StepScreen>;
  return <StepScreen step={0} of={0} onBack={back} scrollKey={mode}>
    {mode !== 'password' && <Image accessibilityLabel="Tavvy" resizeMode="contain" style={{ width: 170, height: 52, marginLeft: -24, marginBottom: 14 }} source={isDark ? require('../../assets/brand/tavvy-logo-horizontal-white.png') : require('../../assets/brand/tavvy-logo-horizontal-dark.png')} />}
    <Title>{copy(TITLE[mode])}</Title>
    {mode === 'forgot' && <View style={{ marginTop: -18, marginBottom: 20 }}><Hint>{copy('Tell us your email and we will send you a link to choose a new one.')}</Hint></View>}
    {(mode === 'signin' || mode === 'signup') && <>{!!returnTo && <View style={{ marginTop: -18, marginBottom: 20 }}><Hint>{copy('We will take you right back to what you were doing.')}</Hint></View>}
      {(providers.apple || providers.google) && <>{providers.apple && provider('logo-apple', 'Continue with Apple', signInWithApple)}{providers.google && provider('logo-google', 'Continue with Google', signInWithGoogle)}<View style={{ marginBottom: 18 }}><Hint center>{copy('or use your email')}</Hint></View></>}</>}
    {mode === 'signup' && <Field label={copy('Your name')} value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" textContentType="name" />}
    {mode !== 'password' && <Field label={copy('Email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />}
    {mode !== 'forgot' && <View><Field label={copy(mode === 'password' ? 'New password' : 'Password')} value={password} onChangeText={setPassword} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} autoComplete={mode === 'signin' ? 'password' : 'new-password'} textContentType={mode === 'signin' ? 'password' : 'newPassword'} style={{ paddingRight: 90 }} onSubmitEditing={submit} />
      <TouchableOpacity accessibilityRole="button" onPress={() => setShow(!show)} style={{ position: 'absolute', right: 6, bottom: 21, minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' }}><Text style={{ color: c.link, fontSize: 15, fontWeight: '700' }}>{copy(show ? 'Hide' : 'Show')}</Text></TouchableOpacity></View>}
    {mode === 'signin' ? <TouchableOpacity accessibilityRole="button" onPress={() => turn('forgot')} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginTop: -10 }}><Text style={{ color: c.link, fontSize: 16, fontWeight: '600' }}>{copy('Forgot your password?')}</Text></TouchableOpacity> : mode !== 'forgot' && <View style={{ marginTop: -16 }}><Hint>{copy('At least 8 characters.')}</Hint></View>}
    {alert}{problem === CONFIRM && <Quiet text={copy(resent ? 'Sent again' : 'Send it again')} onPress={() => { if (!resent) again(); }} />}
    <Main text={copy(BUTTON[mode][busy ? 1 : 0])} disabled={busy} onPress={submit} />
    {mode === 'signin' && <Quiet text={copy('New here? Create an account')} onPress={() => turn('signup')} />}
    {mode === 'signup' && <><Quiet text={copy('Have an account? Sign in')} onPress={() => turn('signin')} /><Hint center>{copy('By creating an account you agree to our')} <Text accessibilityRole="link" style={{ color: c.link }} onPress={() => void Linking.openURL('https://tavvy.com/terms')}>{copy('Terms')}</Text> · <Text accessibilityRole="link" style={{ color: c.link }} onPress={() => void Linking.openURL('https://tavvy.com/privacy')}>{copy('Privacy Policy')}</Text></Hint></>}
  </StepScreen>;
}
