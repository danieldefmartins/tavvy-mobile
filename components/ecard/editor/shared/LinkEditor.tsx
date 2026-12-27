/**
 * LinkEditor -- single link item editor with platform icon, title input, URL input, and remove.
 * Compact row layout ported from the web equivalent using React Native primitives.
 */

import { useReleaseCopy } from '../../../../hooks/useReleaseCopy';
import { ecardColors } from '../../shared-theme';
import React from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinkItem } from '../../../../lib/ecard/editorReducer';

/** Platform icon name and color mappings (Ionicons). */
export const PLATFORM_ICONS: Record<string, { icon: string; color: string }> = {
  instagram: { icon: 'logo-instagram', color: '#E4405F' },
  tiktok: { icon: 'logo-tiktok', color: '#000000' },
  youtube: { icon: 'logo-youtube', color: '#FF0000' },
  twitter: { icon: 'logo-twitter', color: '#1DA1F2' },
  linkedin: { icon: 'logo-linkedin', color: '#0A66C2' },
  facebook: { icon: 'logo-facebook', color: '#1877F2' },
  snapchat: { icon: 'logo-snapchat', color: '#FFFC00' },
  whatsapp: { icon: 'logo-whatsapp', color: '#25D366' },
  telegram: { icon: 'paper-plane', color: '#0088CC' },
  spotify: { icon: 'musical-notes', color: '#1DB954' },
  github: { icon: 'logo-github', color: '#181717' },
  discord: { icon: 'logo-discord', color: '#5865F2' },
  twitch: { icon: 'logo-twitch', color: '#9146FF' },
  pinterest: { icon: 'logo-pinterest', color: '#E60023' },
  dribbble: { icon: 'logo-dribbble', color: '#EA4C89' },
  email: { icon: 'mail', color: '#EA4335' },
  website: { icon: 'globe', color: '#4A90D9' },
  phone: { icon: 'call', color: '#34C759' },
  custom: { icon: 'link', color: '#8E8E93' },
  other: { icon: 'link', color: '#8E8E93' },
};

/** Platform display names. */
const PLATFORM_NAMES: Record<string, string> = {
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  twitter: 'Twitter/X',
  linkedin: 'LinkedIn',
  facebook: 'Facebook',
  snapchat: 'Snapchat',
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  spotify: 'Spotify',
  github: 'GitHub',
  discord: 'Discord',
  twitch: 'Twitch',
  pinterest: 'Pinterest',
  dribbble: 'Dribbble',
  email: 'Email',
  website: 'Website',
  phone: 'Phone',
  custom: 'Custom Link',
  other: 'Other',
};

interface LinkEditorProps {
  link: LinkItem;
  index: number;
  onChange: (index: number, field: string, value: string) => void;
  onRemove: (index: number) => void;
  isDark: boolean;
  total?: number;
  onMove?: (fromIndex: number, toIndex: number) => void;
}

export default function LinkEditor({
  link,
  index,
  onChange,
  onRemove,
  isDark,
  total = 1,
  onMove,
}: LinkEditorProps) {
  const copy = useReleaseCopy(), c = ecardColors(isDark);
  const platformConfig = PLATFORM_ICONS[link.platform] || PLATFORM_ICONS.other;
  const platformName = PLATFORM_NAMES[link.platform] || link.platform;
  const name = link.title || copy(platformName);
  const step = (label: string, icon: keyof typeof Ionicons.glyphMap, action: () => void, off = false) => <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${copy(label)}: ${name}`} disabled={off} onPress={action} style={[styles.step, { opacity: off ? 0.3 : 1 }]}><Ionicons name={icon} size={20} color={label === 'Remove' ? c.bad : c.text} /></TouchableOpacity>;

  return <View style={[styles.container, { backgroundColor: c.soft }]}>
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: platformConfig.color }]}><Ionicons name={platformConfig.icon as any} size={19} color={link.platform === 'snapchat' ? '#000000' : '#FFFFFF'} /></View>
      <TextInput accessibilityLabel={`${copy('Button text')} ${index + 1}`} value={link.title || ''} onChangeText={text => onChange(index, 'title', text)} placeholder={copy(platformName)} placeholderTextColor={c.muted} style={[styles.input, styles.title, { backgroundColor: c.panel, color: c.text }]} />
    </View>
    <TextInput accessibilityLabel={`${copy('Where it goes')} ${index + 1}`} value={link.url || ''} onChangeText={text => onChange(index, 'url', text)} placeholder={copy(link.platform === 'email' ? 'Email' : link.platform === 'phone' || link.platform === 'whatsapp' ? 'Phone' : 'Link')} placeholderTextColor={c.muted} autoCapitalize="none" autoCorrect={false}
      keyboardType={link.platform === 'email' ? 'email-address' : link.platform === 'phone' || link.platform === 'whatsapp' ? 'phone-pad' : 'url'} style={[styles.input, { backgroundColor: c.panel, color: c.text }]} />
    <View style={styles.steps}>
      <Text style={[styles.hidden, { color: c.muted }]}>{link.is_active === false ? copy('Hidden link') : ''}</Text>
      {!!onMove && total > 1 && <>{step('Move up', 'arrow-up', () => onMove(index, index - 1), index === 0)}{step('Move down', 'arrow-down', () => onMove(index, index + 1), index >= total - 1)}</>}
      {step('Remove', 'trash-outline', () => onRemove(index))}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  container: { borderRadius: 20, padding: 12, paddingBottom: 4, marginBottom: 10, gap: 8 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, icon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, borderRadius: 14, paddingHorizontal: 14, fontSize: 16 }, title: { flex: 1, fontWeight: '600' }, steps: { flexDirection: 'row', alignItems: 'center' }, hidden: { flex: 1, fontSize: 14, paddingLeft: 4 }, step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
