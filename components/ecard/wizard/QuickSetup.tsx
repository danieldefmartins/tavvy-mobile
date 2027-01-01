/** Two short screens. The parent owns the values, so changing the design never erases them. */
import React from 'react';
import { ActionSheetIOS, Alert, Image,Platform, ScrollView, StyleSheet, Text, TextInput, TextInputProps, TouchableOpacity, View } from 'react-native';
import { KeyboardAvoidingView } from '../../KeyboardSpace';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useReleaseCopy } from '../../../hooks/useReleaseCopy';
import { ecardColors } from '../shared-theme';

export interface QuickSetupValues { name: string; title: string; photoUri?: string; /** Picture already on the account. */ photoUrl?: string; primaryColor?: string; phone?: string; email?: string; website?: string }
interface QuickSetupProps {
  step: 'about' | 'reach'; value: QuickSetupValues; onChange: (value: QuickSetupValues) => void;
  onNext: () => void; onCreateCard: (data: QuickSetupValues) => void; creating: boolean; disabled?: boolean; isDark: boolean;
}
export default function QuickSetup({ step, value, onChange, onNext, onCreateCard, creating, disabled = false, isDark }: QuickSetupProps) {
  const copy = useReleaseCopy(), c = ecardColors(isDark);
  const photo = value.photoUri || value.photoUrl, named = value.name.trim().length >= 2;
  const ready = named && !creating && (step === 'about' || !disabled);
  const pick = async (camera: boolean) => {
    try {
      if (camera && (await ImagePicker.requestCameraPermissionsAsync()).status !== 'granted') { Alert.alert(copy('Permission needed'), copy('Camera permission is required to take a photo.')); return; }
      const options = { mediaTypes: ['images'] as ImagePicker.MediaType[], allowsEditing: true, aspect: [1, 1] as [number, number], quality: 0.8 };
      const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (!result.canceled && result.assets[0]) onChange({ ...value, photoUri: result.assets[0].uri });
    } catch { Alert.alert(copy('Error'), copy('Failed to pick image. Please try again.')); }
  };
  const choosePhoto = () => {
    if (Platform.OS !== 'ios') { Alert.alert(copy('Your photo'), undefined, [{ text: copy('Cancel'), style: 'cancel' }, { text: copy('Take Photo'), onPress: () => void pick(true) }, { text: copy('Choose from Library'), onPress: () => void pick(false) }], { cancelable: true }); return; }
    ActionSheetIOS.showActionSheetWithOptions({ options: [copy('Cancel'), copy('Take Photo'), copy('Choose from Library')], cancelButtonIndex: 0 }, index => { if (index) void pick(index === 1); });
  };
  const field = (key: 'name' | 'title' | 'phone' | 'email' | 'website', label: string, props: TextInputProps) => <View style={styles.field}><Text style={[styles.label, { color: c.text }]}>{copy(label)}</Text>
    <TextInput accessibilityLabel={copy(label)} value={value[key] || ''} onChangeText={text => onChange({ ...value, [key]: text })} placeholderTextColor={c.muted} style={[styles.input, { backgroundColor: c.panel, color: c.text }]} {...props} /></View>;
  return <KeyboardAvoidingView style={styles.root} behavior="padding" keyboardVerticalOffset={70}>
    <ScrollView key={step} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      {step === 'about' ? <>
        <Text accessibilityRole="header" style={[styles.heading, { color: c.text }]}>{copy('Who is this card for?')}</Text>
        <TouchableOpacity accessibilityRole="button" onPress={choosePhoto} style={styles.photo}><View style={[styles.circle, { backgroundColor: c.panel }]}>{photo ? <Image source={{ uri: photo }} style={styles.image} /> : <Ionicons name="camera-outline" size={28} color={c.muted} />}</View><Text style={[styles.photoText, { color: c.link }]}>{copy(photo ? 'Change photo' : 'Add a photo or logo')}</Text></TouchableOpacity>
        {field('name', 'Your name or business', { autoCapitalize: 'words', textContentType: 'name', maxLength: 100, returnKeyType: 'next' })}
        {field('title', 'What you do', { maxLength: 100, placeholder: copy('e.g. Designer, Founder, Agent'), returnKeyType: 'done' })}
      </> : <>
        <Text accessibilityRole="header" style={[styles.heading, { color: c.text }]}>{copy('How can people reach you?')}</Text>
        <Text style={[styles.lead, { color: c.muted }]}>{copy('Fill in what you want on your card. You can leave any of these empty.')}</Text>
        {field('phone', 'Phone', { keyboardType: 'phone-pad', textContentType: 'telephoneNumber', maxLength: 40 })}
        {field('email', 'Email', { keyboardType: 'email-address', textContentType: 'emailAddress', autoCapitalize: 'none', autoCorrect: false, maxLength: 200 })}
        {field('website', 'Website', { keyboardType: 'url', textContentType: 'URL', autoCapitalize: 'none', autoCorrect: false, maxLength: 500, placeholder: 'example.com' })}
      </>}
    </ScrollView>
    <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !ready }} disabled={!ready} onPress={() => step === 'about' ? onNext() : onCreateCard(value)} style={[styles.main, { backgroundColor: c.accent, opacity: ready ? 1 : 0.45 }]}><Text style={styles.mainText}>{copy(step === 'about' ? 'Next' : creating ? 'Creating your card…' : 'Create my card')}</Text></TouchableOpacity>
  </KeyboardAvoidingView>;
}
const styles = StyleSheet.create({
  root: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' }, content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24 }, heading: { fontSize: 28, fontWeight: '700', letterSpacing: -0.7, marginBottom: 20 }, lead: { fontSize: 16, lineHeight: 23, marginTop: -10, marginBottom: 20 },
  photo: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 22 }, circle: { width: 76, height: 76, borderRadius: 38, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, image: { width: 76, height: 76 }, photoText: { fontSize: 16, fontWeight: '700' },
  field: { marginBottom: 18 }, label: { fontSize: 15, fontWeight: '600', marginBottom: 8 }, input: { minHeight: 54, borderRadius: 16, paddingHorizontal: 16, fontSize: 17 },
  main: { minHeight: 54, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginHorizontal: 20, marginBottom: 12 }, mainText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
});
