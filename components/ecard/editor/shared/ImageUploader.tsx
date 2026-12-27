/**
 * ImageUploader -- image upload component with preview for the card editor.
 * Uses expo-image-picker for photo selection. Supports circle, square, and banner shapes.
 */

import { useReleaseCopy } from '../../../../hooks/useReleaseCopy';
import { ecardColors } from '../../shared-theme';
import React from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';


interface ImageUploaderProps {
  imageUrl?: string | null;
  onImageSelected: (uri: string) => void;
  onRemove?: () => void;
  label: string;
  shape?: 'circle' | 'square' | 'banner';
  width?: number;
  height?: number;
  isDark: boolean;
}

export default function ImageUploader({
  imageUrl,
  onImageSelected,
  onRemove,
  label,
  shape = 'circle',
  width = 100,
  height,
  isDark,
}: ImageUploaderProps) {
  const copy = useReleaseCopy(), c = ecardColors(isDark);
  const w = shape === 'banner' ? 148 : Math.max(76, Math.min(width, 88)), h = shape === 'banner' ? 78 : w;
  const borderRadius = shape === 'circle' ? w / 2 : 18;

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        onImageSelected(result.assets[0].uri);
      }
    } catch (error) {
      Alert.alert(copy('Error'), copy('Failed to pick image. Please try again.'));
    }
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={copy(imageUrl ? 'Change photo' : label)} onPress={pickImage} activeOpacity={0.8} style={[styles.picture, { width: w, height: h, borderRadius, backgroundColor: c.soft }]}>
        {imageUrl ? <Image source={{ uri: imageUrl }} style={{ width: w, height: h }} resizeMode="cover" /> : <Ionicons name="camera-outline" size={26} color={c.muted} />}
      </TouchableOpacity>
      <View style={styles.actions}>
        <TouchableOpacity accessibilityRole="button" style={[styles.action, { backgroundColor: c.tint }]} onPress={pickImage}><Text style={[styles.actionText, { color: c.link }]}>{copy(imageUrl ? 'Change' : label)}</Text></TouchableOpacity>
        {!!imageUrl && onRemove && <TouchableOpacity accessibilityRole="button" style={styles.action} onPress={onRemove}><Text style={[styles.actionText, { color: c.bad }]}>{copy('Remove')}</Text></TouchableOpacity>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  picture: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  actions: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  action: { minHeight: 44, borderRadius: 22, paddingHorizontal: 17, justifyContent: 'center' }, actionText: { fontSize: 15, fontWeight: '700' },
});
