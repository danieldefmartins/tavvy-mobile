import FocusedStatusBar, { useRestoreFocusedStatusBar } from '../../FocusedStatusBar';
/** Swipe through pictures of the real cards. The full preview opens the live renderer. */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, FlatList, Image, TouchableOpacity, ScrollView, Modal, useWindowDimensions, StyleSheet, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Template } from '../../../config/eCardTemplates';
import { StudioPreviewFrame } from '../editor/StudioPreview';
import { ecardColors } from '../shared-theme';
import { templatePreviewData } from '../../../lib/ecard/templatePreviewData';
import { templatesForBrowse, BrowsePlan, isFreeDesign, canUseTemplate } from '../../../lib/ecard/templateSelection';
import { useReleaseCopy } from '../../../hooks/useReleaseCopy';

const GAP = 18, SHAPE = 760 / 360;
/** The same pictures tavvy.com shows, taken from the real card in that design and colour. */
export const designPicture = (templateId: string, schemeId: string) => `https://tavvy.com/images/ecard-designs/${templateId}--${schemeId}.webp`;
interface TemplateGalleryProps {
  /** A gallery filter, never the persisted card_type. */
  cardType: string; planFilter?: BrowsePlan;
  countryTemplate?: string;
  selectedTemplateId: string | null;
  selectedColorSchemeId: string | null;
  onSelect: (templateId: string, colorSchemeId: string) => void;
  isPro: boolean;
  isDark: boolean;
  onAvailabilityChange?: (available: boolean) => void;
}
export default function TemplateGallery({ cardType, planFilter='all', countryTemplate, selectedTemplateId, selectedColorSchemeId, onSelect, isPro, isDark, onAvailabilityChange }: TemplateGalleryProps) {
  const copy = useReleaseCopy(), c = ecardColors(isDark);
  const restoreStatusBar = useRestoreFocusedStatusBar(isDark ? 'light-content' : 'dark-content');
  const { width } = useWindowDimensions();
  const [availableWidth, setAvailableWidth] = useState(width), [stageHeight, setStageHeight] = useState(420);
  const cardWidth = Math.round(Math.max(120, Math.min(330, availableWidth * 0.68, (stageHeight - 16) / SHAPE)));
  const interval = cardWidth + GAP, sidePadding = Math.max(0, (availableWidth - cardWidth) / 2);
  const [fullPreview, setFullPreview] = useState(false), [missing, setMissing] = useState<Record<string, boolean>>({});
  const filtered = useMemo(() => {
    const result = templatesForBrowse(cardType,planFilter);
    return countryTemplate ? [...result.filter(item => item.id === countryTemplate), ...result.filter(item => item.id !== countryTemplate)] : result;
  }, [cardType, planFilter, countryTemplate]);
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, filtered.findIndex(item => item.id === selectedTemplateId)));
  const [colors, setColors] = useState<Record<string, string>>(() => selectedTemplateId && selectedColorSchemeId ? { [selectedTemplateId]: selectedColorSchemeId } : {});
  const list = useRef<FlatList<Template>>(null);
  const active = filtered[activeIndex];
  const schemeFor = useCallback((template: Template) => template.colorSchemes.find(item => item.id === colors[template.id]) || template.colorSchemes.find(item=>canUseTemplate(template,item.id,isPro)) || template.colorSchemes[0], [colors,isPro]);
  const activeScheme = active ? schemeFor(active) : undefined;
  const activeAllowed = !!active && !!activeScheme && canUseTemplate(active, activeScheme.id, isPro);

  useEffect(() => {
    if (selectedTemplateId && selectedColorSchemeId) setColors(previous => previous[selectedTemplateId] === selectedColorSchemeId ? previous : { ...previous, [selectedTemplateId]: selectedColorSchemeId });
  }, [selectedTemplateId, selectedColorSchemeId]);
  useEffect(() => {
    onAvailabilityChange?.(activeAllowed && active?.id === selectedTemplateId && activeScheme?.id === selectedColorSchemeId);
  }, [activeAllowed, active?.id, activeScheme?.id, selectedTemplateId, selectedColorSchemeId, onAvailabilityChange]);
  useEffect(() => {
    const timer = setTimeout(() => list.current?.scrollToOffset({ offset: activeIndex * interval, animated: false }), 0);
    return () => clearTimeout(timer);
    // Preserve the currently viewed design when the device rotates, without choosing another design.
  }, [interval]);

  const selectAt = (index: number) => {
    const template = filtered[index]; if (!template) return;
    setActiveIndex(index);
    const scheme = schemeFor(template);
    if (canUseTemplate(template, scheme.id, isPro)) onSelect(template.id, scheme.id);
  };
  const press = (index: number) => {
    if (index === activeIndex) { setFullPreview(true); return; }
    selectAt(index); list.current?.scrollToOffset({ offset: interval * index, animated: true });
    void Haptics.selectionAsync();
  };
  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) => selectAt(Math.max(0, Math.min(filtered.length - 1, Math.round(event.nativeEvent.contentOffset.x / interval))));
  const chooseColor = (schemeId: string) => {
    if (!active || !canUseTemplate(active, schemeId, isPro)) return;
    setColors(previous => ({ ...previous, [active.id]: schemeId })); onSelect(active.id, schemeId); void Haptics.selectionAsync();
  };
  const currentExample = useMemo(() => active ? templatePreviewData(active, activeScheme?.id) : null, [active, activeScheme?.id]);
  const plan = !active ? '' : !activeAllowed ? 'Requires Pro' : active.isPremium || !activeScheme?.isFree ? 'Pro' : 'Free';

  return <View style={styles.root} onLayout={event => setAvailableWidth(event.nativeEvent.layout.width)}>
    <FlatList ref={list} horizontal style={styles.carousel} data={filtered} keyExtractor={item => item.id}
      onLayout={event => setStageHeight(event.nativeEvent.layout.height)}
      showsHorizontalScrollIndicator={false} snapToInterval={interval} snapToAlignment="start" decelerationRate="fast"
      onMomentumScrollEnd={settle} onScrollEndDrag={settle} onScrollBeginDrag={() => onAvailabilityChange?.(false)}
      contentContainerStyle={{ paddingLeft: sidePadding, paddingRight: Math.max(0, sidePadding - GAP), alignItems: 'center' }}
      getItemLayout={(_, index) => ({ length: interval, offset: interval * index, index })}
      initialScrollIndex={activeIndex} extraData={`${activeIndex}:${JSON.stringify(colors)}:${JSON.stringify(missing)}:${isPro}:${isDark}:${cardWidth}`}
      renderItem={({ item, index }) => {
        const scheme = schemeFor(item), key = `${item.id}--${scheme.id}`;
        return <TouchableOpacity activeOpacity={0.92} accessibilityRole="button" accessibilityLabel={`${copy(item.name)} · ${copy(index === activeIndex ? 'Open full preview' : 'Preview')}`} onPress={() => press(index)}
          style={[styles.phone, { width: cardWidth, height: cardWidth * SHAPE, marginRight: GAP, opacity: index === activeIndex ? 1 : 0.55 }]}>
          {missing[key]
            ? <LinearGradient colors={[scheme.primary, scheme.secondary || scheme.primary]} style={[styles.picture, styles.missing]}><Text style={styles.missingText}>{copy(item.name)}</Text></LinearGradient>
            : <Image source={{ uri: designPicture(item.id, scheme.id) }} resizeMode="cover" style={styles.picture} onError={() => setMissing(previous => ({ ...previous, [key]: true }))} />}
        </TouchableOpacity>;
      }} />
    {active ? <View>
      <View accessibilityLiveRegion="polite" style={styles.label}><Text style={[styles.name, { color: c.text }]}>{copy(active.name)}</Text><Text style={[styles.plan, { color: c.muted }]}>{copy(plan)} · {activeIndex + 1} / {filtered.length}</Text></View>
      <ScrollView horizontal style={styles.swatchRow} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.swatches}>
        {active.colorSchemes.filter(scheme=>planFilter!=='free'||scheme.isFree===true).map(scheme => {
          const locked = !canUseTemplate(active, scheme.id, isPro), chosen = activeScheme?.id === scheme.id;
          return <TouchableOpacity key={scheme.id} accessibilityRole="button" accessibilityLabel={`${scheme.name}${locked ? ' · Pro' : ''}`} accessibilityState={{ selected: chosen, disabled: locked }} disabled={locked} onPress={() => chooseColor(scheme.id)} style={[styles.swatch, { borderColor: chosen ? c.link : 'transparent' }]}>
            <LinearGradient colors={[scheme.primary, scheme.secondary]} style={styles.swatchFill} />
            {locked && <View style={styles.lock}><Ionicons name="lock-closed" color="#FFFFFF" size={10} /></View>}
          </TouchableOpacity>;
        })}
      </ScrollView>
      {isFreeDesign(active)&&!isPro&&active.colorSchemes.some(color=>!color.isFree)&&<Text style={[styles.free, { color: c.muted }]}>{copy('Free design. Some colors require Pro.')}</Text>}
    </View> : <Text style={[styles.free, { color: c.muted }]}>{copy('No designs match these filters. Choose All plans or another category.')}</Text>}
    <Modal visible={fullPreview} animationType="slide" onRequestClose={() => setFullPreview(false)} presentationStyle="fullScreen" onShow={restoreStatusBar} onDismiss={restoreStatusBar}>
      <SafeAreaProvider>
      <FocusedStatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <SafeAreaView style={[styles.root, { backgroundColor: c.bg }]} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.modalHeader}><Text accessibilityRole="header" style={[styles.modalTitle, { color: c.text }]}>{active?copy(active.name):''}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Close preview')} onPress={() => setFullPreview(false)} style={[styles.control, { backgroundColor: c.panel }]}><Ionicons name="close" size={22} color={c.text} /></TouchableOpacity></View>
        {currentExample && <StudioPreviewFrame isDark={isDark} card={currentExample.card} links={currentExample.links} showCaption={false} />}
      </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  </View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0 }, control: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' }, carousel: { flex: 1 },
  phone: { borderRadius: 34, padding: 6, backgroundColor: '#17151C', shadowColor: '#140C1E', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 6 },
  picture: { flex: 1, width: '100%', borderRadius: 28, backgroundColor: '#E9E6EE', overflow: 'hidden' }, missing: { alignItems: 'center', justifyContent: 'center', padding: 16 }, missingText: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', textAlign: 'center' },
  label: { alignItems: 'center', gap: 3, paddingTop: 12 }, name: { fontSize: 19, fontWeight: '700', letterSpacing: -0.3 }, plan: { fontSize: 14 }, free: { fontSize: 13, textAlign: 'center', paddingHorizontal: 20, paddingBottom: 4 },
  swatchRow: { flexGrow: 0 }, swatches: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 8, gap: 6 }, swatch: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  swatchFill: { width: 32, height: 32, borderRadius: 16 }, lock: { position: 'absolute', bottom: 3, right: 1, backgroundColor: '#334155', borderRadius: 8, padding: 3 },
  modalHeader: { minHeight: 56, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center' }, modalTitle: { flex: 1, fontSize: 19, fontWeight: '700' },
});
