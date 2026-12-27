import { useReleaseCopy } from '../../../../hooks/useReleaseCopy';
/**
 * LinksSection -- Manage link items with a platform picker and no plan-based count limit.
 * Mobile port of the web LinksSection using React Native primitives.
 */

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useEditor } from '../../../../lib/ecard/EditorContext';
import EditorSection from '../shared/EditorSection';
import LinkEditor from '../shared/LinkEditor';
import PlatformPicker from '../shared/PlatformPicker';
import { readPastedLink } from '../../../../lib/ecard/pastedLink';
import { orderRequestKey } from '../../../../lib/orderService';

// ── Constants ────────────────────────────────────────────────────────────────


// ── Props ────────────────────────────────────────────────────────────────────

interface LinksSectionProps {
  isDark: boolean;
  isPro: boolean;
}

// ── Component ────────────────────────────────────────────────────────────────

export default function LinksSection({ isDark, isPro }: LinksSectionProps) {
  const copy = useReleaseCopy();
  const { state, dispatch } = useEditor();
  const links = state.links;
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pasted, setPasted] = useState(''), [pasteError, setPasteError] = useState(false);
  const addPasted = () => {
    const link = readPastedLink(pasted);
    if (!link) { setPasteError(!!pasted.trim()); return; }
    dispatch({ type: 'ADD_LINK', link: { id: orderRequestKey(), platform: link.platform, title: copy(link.title), url: link.url, sort_order: links.length, is_active: true } });
    setPasted(''); setPasteError(false);
  };

  const textPrimary = isDark ? '#FFFFFF' : '#111111';
  const textSecondary = isDark ? '#94A3B8' : '#6B7280';
  const borderColor = isDark ? '#334155' : '#E5E7EB';


  // -- Handlers ---------------------------------------------------------------

  const handleAddLink = useCallback(
    (platformId: string) => {

      const newLink = {
        id: orderRequestKey(),
        platform: platformId,
        title: '',
        url: '',
        sort_order: links.length,
        is_active: true,
      };

      dispatch({ type: 'ADD_LINK', link: newLink });
      setPickerVisible(false);
    },
    [links.length, dispatch],
  );

  const handleUpdateLink = useCallback(
    (index: number, field: string, value: string) => {
      const link = links[index];
      if (!link) return;
      dispatch({ type: 'UPDATE_LINK', id: link.id, updates: { [field]: value } });
    },
    [links, dispatch],
  );

  const handleRemoveLink = useCallback(
    (index: number) => {
      const link = links[index];
      if (!link) return;

      Alert.alert(
        copy('Remove this link?'),
        undefined,
        [
          { text: copy('Cancel'), style: 'cancel' },
          {
            text: copy('Remove'),
            style: 'destructive',
            onPress: () => dispatch({ type: 'REMOVE_LINK', id: link.id }),
          },
        ],
      );
    },
    [links, dispatch, copy],
  );

  // -- Render -----------------------------------------------------------------

  return (
    <EditorSection
      id="links"
      title="Links & actions"
      icon="link"
      defaultOpen={true}
      isDark={isDark}
    >
      {/* Paste anything: the type, icon and title are filled in automatically. */}
      <View style={styles.paste}>
        <TextInput accessibilityLabel={copy('Paste a link, email or phone number')} placeholder={copy('Paste a link, email or phone number')} placeholderTextColor={textSecondary} value={pasted} onChangeText={value => { setPasted(value); setPasteError(false); }} onSubmitEditing={addPasted} returnKeyType="done" autoCapitalize="none" autoCorrect={false}
          style={[styles.pasteInput, { color: textPrimary, borderColor: pasteError ? '#B42318' : borderColor, backgroundColor: isDark ? '#1E293B' : '#FFFFFF' }]} />
        <TouchableOpacity accessibilityRole="button" disabled={!pasted.trim()} onPress={addPasted} style={[styles.pasteButton, { opacity: pasted.trim() ? 1 : 0.45 }]}><Text style={styles.pasteText}>{copy('Add')}</Text></TouchableOpacity>
      </View>
      {pasteError && <Text accessibilityRole="alert" style={{ color: isDark ? '#FCA5A5' : '#B42318', fontSize: 14, marginBottom: 12 }}>{copy('That does not look like a link. Try something like example.com.')}</Text>}

      {/* Link list */}
      {links.length > 0 && (
        <View style={styles.linkList}>
          {links.map((link, index) => (
            <LinkEditor
              key={link.id}
              link={link}
              index={index}
              onChange={handleUpdateLink}
              onRemove={handleRemoveLink}
              onMove={(fromIndex, toIndex) => dispatch({ type: 'REORDER_LINKS', fromIndex, toIndex })}
              total={links.length}
              isDark={isDark}
            />
          ))}
        </View>
      )}

      {/* Add link button */}
      {(
        <TouchableOpacity
          style={[styles.addButton, { borderColor }]}
          onPress={() => setPickerVisible(true)}
          activeOpacity={0.7}
        >
          <Ionicons name="add" size={18} color={isDark ? '#D3A4EE' : '#6C2496'} />
          <Text style={[styles.addButtonText, { color: isDark ? '#D3A4EE' : '#6C2496' }]}>{copy('Choose a type instead')}</Text>
        </TouchableOpacity>
      )}

      {/* Platform picker modal */}
      <PlatformPicker
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        onSelect={handleAddLink}
        isDark={isDark}
      />
    </EditorSection>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  paste: { flexDirection: 'row', gap: 8, marginBottom: 14 }, pasteInput: { flex: 1, minHeight: 50, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, fontSize: 16 }, pasteButton: { minHeight: 50, paddingHorizontal: 18, borderRadius: 14, backgroundColor: '#6C2496', justifyContent: 'center' }, pasteText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  linkList: {
    gap: 10,
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 16,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 16,
  },
  warningTextContainer: {
    flex: 1,
  },
  warningTitle: {
    fontSize: 13,
    fontWeight: '500',
    color: '#F59E0B',
  },
  warningSubtitle: {
    fontSize: 12,
    marginTop: 4,
  },
  countContainer: {
    marginBottom: 12,
  },
  countText: {
    fontSize: 12,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 10,
  },
  addButtonText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#6C2496',
  },
});
