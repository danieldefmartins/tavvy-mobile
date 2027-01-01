import { useReleaseCopy } from '../../../../hooks/useReleaseCopy';
/**
 * AdvancedSection -- professional badges, category, and contact form toggle.
 * Only shown for pro templates. Collapsed by default.
 *
 * React Native port of the web AdvancedSection.
 */

import React from 'react';
import {
  View,
  Text,
  Switch,
  StyleSheet,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useEditor } from '../../../../lib/ecard/EditorContext';
import EditorSection from '../shared/EditorSection';
import EditorField from '../shared/EditorField';
import { visibleFormBlock, setFormBlockEnabled } from '../../../../lib/ecard/formBlock';

interface AdvancedSectionProps {
  isDark: boolean;
  isPro: boolean;
}

export default function AdvancedSection({ isDark, isPro }: AdvancedSectionProps) {
  const copy = useReleaseCopy();
  const { state, dispatch } = useEditor();
  const navigation = useNavigation<any>();
  const card = state.card;

  if (!card) return null;

  const textPrimary = isDark ? '#FFFFFF' : '#111111';
  const textSecondary = isDark ? '#94A3B8' : '#6B7280';
  const borderColor = isDark ? '#334155' : '#E5E7EB';
  const rowText = isDark ? '#E2E8F0' : '#374151';

  const toggleBadge = (field: string) => {
    dispatch({ type: 'SET_FIELD', field: field as any, value: !(card as any)[field] });
  };

  return (
    <EditorSection
      id="advanced"
      title={copy("Professional details & contact form")}
      icon={"settings"}
      defaultOpen={false}
      isDark={isDark}
    >
      {/* ===== Professional Badges ===== */}
      <View style={styles.block}>
        <Text style={[styles.subHeading, { color: rowText }]}>
          {copy('Professional Badges')}
        </Text>

        <ToggleRow
          label={copy('Licensed')}
          checked={!!card.show_licensed_badge}
          onToggle={() => toggleBadge('show_licensed_badge')}
          isDark={isDark}
          borderColor={borderColor}
          textColor={rowText}
        />
        <ToggleRow
          label={copy('Insured')}
          checked={!!card.show_insured_badge}
          onToggle={() => toggleBadge('show_insured_badge')}
          isDark={isDark}
          borderColor={borderColor}
          textColor={rowText}
        />
        <ToggleRow
          label={copy('Bonded')}
          checked={!!card.show_bonded_badge}
          onToggle={() => toggleBadge('show_bonded_badge')}
          isDark={isDark}
          borderColor={borderColor}
          textColor={rowText}
        />
        <ToggleRow
          label={copy('Tavvy Verified')}
          checked={!!card.show_tavvy_verified_badge}
          onToggle={() => toggleBadge('show_tavvy_verified_badge')}
          isDark={isDark}
          borderColor={borderColor}
          textColor={rowText}
          isLast
        />

        {/* Badge Approval Status */}
        {(card as any).badge_approval_status && (card as any).badge_approval_status !== 'none' && (
          <View style={[styles.approvalStatus, {
            backgroundColor: (card as any).badge_approval_status === 'pending'
              ? (isDark ? '#422006' : '#FFFBEB')
              : (card as any).badge_approval_status === 'approved'
              ? (isDark ? '#064E3B' : '#ECFDF5')
              : (isDark ? '#7F1D1D' : '#FEF2F2'),
          }]}>
            <Text style={{
              fontSize: 13, fontWeight: '500',
              color: (card as any).badge_approval_status === 'pending'
                ? (isDark ? '#FDE68A' : '#92400E')
                : (card as any).badge_approval_status === 'approved'
                ? (isDark ? '#6EE7B7' : '#059669')
                : (isDark ? '#FCA5A5' : '#DC2626'),
            }}>
              {(card as any).badge_approval_status === 'pending' && copy('Pending review')}
              {(card as any).badge_approval_status === 'approved' && copy('Approved')}
              {(card as any).badge_approval_status === 'rejected' && copy('Rejected')}
            </Text>
          </View>
        )}
      </View>

      {/* ===== Professional Category ===== */}
      <EditorField
        label="Professional Category"
        value={card.professional_category || ''}
        onChange={(v) =>
          dispatch({
            type: 'SET_FIELD',
            field: 'professional_category' as any,
            value: v,
          })
        }
        placeholder="e.g. Real Estate, Marketing"
        isDark={isDark}
      />

      {/* ===== Contact Form Toggle ===== */}
      <View style={styles.formBlock}>
        <Text style={[styles.subHeading, { color: rowText }]}>
          {copy('Contact form')} · Pro</Text>

        <ToggleRow
          label={copy("Show contact form on card")}
          checked={!!visibleFormBlock(card.form_block)}
          onToggle={() => {
            const enabled = !!visibleFormBlock(card.form_block);
            if (!enabled && !isPro) {
              Alert.alert(copy('Pro feature'), copy('Contact forms are included with Pro. Existing form settings are preserved when you turn the form off.'), [
                { text: copy('Keep editing'), style: "cancel" },
                { text: copy('View Pro plan'), onPress: () => navigation.navigate('ECardPremiumUpsell') },
              ]);
              return;
            }
            dispatch({ type: 'SET_FIELD', field: 'form_block', value: setFormBlockEnabled(card.form_block, !enabled) });
          }}
          isDark={isDark}
          borderColor={borderColor}
          textColor={rowText}
          isLast
        />
        <Text style={[styles.helperText, { color: textSecondary }]}>
          {copy('When enabled, visitors can send you messages through your card.')}
        </Text>
      </View>
    </EditorSection>
  );
}

// ── Helper Component ─────────────────────────────────────────────────────────

function ToggleRow({
  label,
  checked,
  onToggle,
  isDark,
  borderColor,
  textColor,
  isLast = false,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
  isDark: boolean;
  borderColor: string;
  textColor: string;
  isLast?: boolean;
}) {
  return (
    <View
      style={[
        styles.toggleRow,
        !isLast && { borderBottomWidth: 1, borderBottomColor: borderColor },
      ]}
    >
      <Text style={[styles.toggleLabel, { color: textColor }]}>{label}</Text>
      <Switch
        value={checked}
        onValueChange={onToggle}
        trackColor={{
          false: isDark ? '#475569' : '#D1D5DB',
          true: '#6C2496',
        }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  block: {
    marginBottom: 20,
  },
  approvalStatus: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  formBlock: {
    marginTop: 8,
  },
  subHeading: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  toggleLabel: {
    fontSize: 14,
    flex: 1,
    marginRight: 12,
  },
  helperText: {
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
  },
});
