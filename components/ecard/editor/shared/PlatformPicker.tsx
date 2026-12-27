/**
 * PlatformPicker -- modal grid of social platform icons for adding links.
 * 4-column grid inside a modal with semi-transparent backdrop.
 */

import { useReleaseCopy } from '../../../../hooks/useReleaseCopy';
import { ecardColors } from '../../shared-theme';
import ECardSheet from '../../ECardSheet';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';


export interface SocialPlatform {
  id: string;
  name: string;
  icon: string;
  color: string;
}

export const SOCIAL_PLATFORMS: SocialPlatform[] = [
  { id: 'instagram', name: 'Instagram', icon: 'logo-instagram', color: '#E4405F' },
  { id: 'tiktok', name: 'TikTok', icon: 'logo-tiktok', color: '#000000' },
  { id: 'youtube', name: 'YouTube', icon: 'logo-youtube', color: '#FF0000' },
  { id: 'twitter', name: 'Twitter/X', icon: 'logo-twitter', color: '#1DA1F2' },
  { id: 'linkedin', name: 'LinkedIn', icon: 'logo-linkedin', color: '#0A66C2' },
  { id: 'facebook', name: 'Facebook', icon: 'logo-facebook', color: '#1877F2' },
  { id: 'whatsapp', name: 'WhatsApp', icon: 'logo-whatsapp', color: '#25D366' },
  { id: 'snapchat', name: 'Snapchat', icon: 'logo-snapchat', color: '#FFFC00' },
  { id: 'spotify', name: 'Spotify', icon: 'musical-notes', color: '#1DB954' },
  { id: 'github', name: 'GitHub', icon: 'logo-github', color: '#181717' },
  { id: 'discord', name: 'Discord', icon: 'logo-discord', color: '#5865F2' },
  { id: 'pinterest', name: 'Pinterest', icon: 'logo-pinterest', color: '#E60023' },
  { id: 'twitch', name: 'Twitch', icon: 'logo-twitch', color: '#9146FF' },
  { id: 'telegram', name: 'Telegram', icon: 'paper-plane', color: '#0088CC' },
  { id: 'email', name: 'Email', icon: 'mail', color: '#EA4335' },
  { id: 'website', name: 'Website', icon: 'globe', color: '#4A90D9' },
  { id: 'phone', name: 'Phone', icon: 'call', color: '#34C759' },
  { id: 'other', name: 'Other', icon: 'link', color: '#8E8E93' },
];

interface PlatformPickerProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (platform: string) => void;
  excludeIds?: string[];
  isDark: boolean;
}

export default function PlatformPicker({
  visible,
  onClose,
  onSelect,
  excludeIds = [],
  isDark,
}: PlatformPickerProps) {
  const copy = useReleaseCopy(), c = ecardColors(isDark);
  const filtered = SOCIAL_PLATFORMS.filter(p => !excludeIds.includes(p.id));

  const handleSelect = (platformId: string) => {
    onSelect(platformId);
    onClose();
  };

  if (!visible) return null;
  return <ECardSheet title={copy('What do you want to add?')} onClose={onClose} isDark={isDark}>
    <View style={styles.grid}>{filtered.map(platform => <TouchableOpacity key={platform.id} accessibilityRole="button" onPress={() => handleSelect(platform.id)} style={[styles.item, { backgroundColor: c.soft }]}>
      <View style={[styles.icon, { backgroundColor: platform.color }]}><Ionicons name={platform.icon as any} size={19} color={platform.id === 'snapchat' ? '#000000' : '#FFFFFF'} /></View>
      <Text numberOfLines={1} style={[styles.name, { color: c.text }]}>{copy(platform.name)}</Text>
    </TouchableOpacity>)}</View>
  </ECardSheet>;
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 },
  item: { flexGrow: 1, flexBasis: '46%', minHeight: 58, borderRadius: 17, paddingHorizontal: 11, flexDirection: 'row', alignItems: 'center', gap: 11 },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, name: { flex: 1, fontSize: 15, fontWeight: '600' },
});
