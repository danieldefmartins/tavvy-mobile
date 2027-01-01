/** Bottom sheet used by every eCard screen. */
import React from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { KeyboardAvoidingView } from '../KeyboardSpace';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { ecardColors } from './shared-theme';

export default function ECardSheet({ title, onClose, isDark, scroll = true, children }: { title: string; onClose: () => void; isDark: boolean; scroll?: boolean; children: React.ReactNode }) {
  const copy = useReleaseCopy(), insets = useSafeAreaInsets(), c = ecardColors(isDark);
  return <Modal visible statusBarTranslucent navigationBarTranslucent transparent animationType="slide" onRequestClose={onClose}>
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      <Pressable style={styles.dim} onPress={onClose} accessibilityRole="button" accessibilityLabel={copy('Close')} />
      <View accessibilityViewIsModal style={[styles.panel, { backgroundColor: c.panel, paddingBottom: Math.max(insets.bottom, 18) }]}>
        <View style={styles.top}><Text accessibilityRole="header" numberOfLines={2} style={[styles.title, { color: c.text }]}>{title}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Close')} onPress={onClose} style={[styles.close, { backgroundColor: c.soft }]}><Ionicons name="close" size={22} color={c.text} /></TouchableOpacity></View>
        {scroll ? <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView> : children}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}
const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' }, dim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,12,20,0.5)' },
  panel: { maxHeight: '90%', width: '100%', maxWidth: 560, alignSelf: 'center', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 18 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }, title: { flex: 1, fontSize: 21, fontWeight: '700', letterSpacing: -0.4 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, body: { flexGrow: 0 },
});
