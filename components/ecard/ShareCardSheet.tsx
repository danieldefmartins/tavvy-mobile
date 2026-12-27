/** Everything for handing a card to someone: scan it, send it, copy it or save the code. */
import React, { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import QRCode from 'react-native-qrcode-svg';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { saveQRCodeToCameraRoll } from '../../lib/ecard/saveQRCode';
import { cardAddress, shareTargets } from '../../lib/ecard/shareLinks';
import ECardSheet from './ECardSheet';
import { ecardColors } from './shared-theme';

interface Props { card: { id?: string; slug?: string | null; is_published?: boolean }; title?: string; isDark: boolean; onClose: () => void; onPublish?: () => void; publishing?: boolean }
export default function ShareCardSheet({ card, title, isDark, onClose, onPublish, publishing }: Props) {
  const copy = useReleaseCopy(), c = ecardColors(isDark), url = cardAddress(card), code = useRef<any>(null);
  const [copied, setCopied] = useState(false), [failed, setFailed] = useState('');
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(false), 2200); return () => clearTimeout(timer); }, [copied]);
  const attempt = async (work: () => Promise<unknown>, message: string) => { try { setFailed(''); await work(); } catch { setFailed(message); } };
  const targets = shareTargets(url, copy('Here is my card:'));
  const ways: [string, keyof typeof Ionicons.glyphMap, () => void][] = [
    [copied ? 'Copied' : 'Copy link', copied ? 'checkmark' : 'copy-outline', () => void attempt(async () => { await Clipboard.setStringAsync(url); setCopied(true); void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); }, 'The link could not be copied. Press and hold the address to copy it.')],
    ['Text', 'chatbubble-outline', () => void attempt(() => Linking.openURL(targets.sms), 'Sharing was unavailable. You can copy the card link.')],
    ['WhatsApp', 'logo-whatsapp', () => void attempt(() => Linking.openURL(targets.whatsapp), 'Sharing was unavailable. You can copy the card link.')],
    ['Email', 'mail-outline', () => void attempt(() => Linking.openURL(targets.email), 'Sharing was unavailable. You can copy the card link.')],
    ['Save QR', 'download-outline', () => void saveQRCodeToCameraRoll(code.current)],
  ];
  return <ECardSheet title={title || copy('Share your card')} onClose={onClose} isDark={isDark}>
    {card.is_published !== true ? <View><Text style={[styles.note, { color: c.muted }]}>{copy('Your card is still private. Publish it and your link and QR code start working right away.')}</Text>
      {onPublish && <TouchableOpacity accessibilityRole="button" disabled={publishing} onPress={onPublish} style={[styles.main, { backgroundColor: c.accent, opacity: publishing ? 0.6 : 1 }]}><Text style={styles.mainText}>{copy(publishing ? 'Publishing…' : 'Publish and share')}</Text></TouchableOpacity>}</View>
    : <View><View style={styles.code}><QRCode value={url} size={200} backgroundColor="#FFFFFF" color="#000000" getRef={value => { code.current = value; }} /></View>
      <Text selectable style={[styles.address, { color: c.text }]}>{url.replace('https://', '')}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={() => void attempt(() => Share.share(Platform.OS === 'ios' ? { url } : { message: url }), 'Sharing was unavailable. You can copy the card link.')} style={[styles.main, { backgroundColor: c.accent }]}><Ionicons name="share-outline" size={21} color="#FFFFFF" /><Text style={styles.mainText}>{copy('Share')}</Text></TouchableOpacity>
      <View style={styles.ways}>{ways.map(([label, icon, action]) => <TouchableOpacity key={icon} accessibilityRole="button" onPress={action} style={styles.way}><View style={[styles.wayIcon, { backgroundColor: c.soft }]}><Ionicons name={icon} size={22} color={c.text} /></View><Text style={[styles.wayText, { color: c.text }]}>{copy(label)}</Text></TouchableOpacity>)}</View></View>}
    {!!failed && <Text accessibilityRole="alert" style={[styles.failed, { color: c.bad }]}>{copy(failed)}</Text>}
  </ECardSheet>;
}
const styles = StyleSheet.create({
  note: { fontSize: 16, lineHeight: 24, marginBottom: 18 }, code: { alignSelf: 'center', padding: 16, borderRadius: 24, backgroundColor: '#FFFFFF', shadowColor: '#140C1E', shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 4, marginTop: 4, marginBottom: 14 },
  address: { textAlign: 'center', fontSize: 16, fontWeight: '600', marginBottom: 18 }, main: { minHeight: 54, borderRadius: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }, mainText: { color: '#FFFFFF', fontSize: 17, fontWeight: '700' },
  ways: { flexDirection: 'row', justifyContent: 'space-between', gap: 4, marginTop: 18 }, way: { flex: 1, alignItems: 'center', gap: 7 }, wayIcon: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }, wayText: { fontSize: 12.5, textAlign: 'center' }, failed: { marginTop: 14, fontSize: 14, textAlign: 'center' },
});
