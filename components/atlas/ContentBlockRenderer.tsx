/** The body of an Atlas article, block by block. Colors and size come from the page, so it stays readable on any paper. */
import React, { useEffect, useState } from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useCatalogCopy } from '../../hooks/useCatalogCopy';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { getCoverImageUrl } from '../../lib/imageUtils';
import { placesById, placeSummary } from '../../lib/savedPlaces';
import { supabase } from '../../lib/supabaseClient';
import { useStepColors } from '../steps/StepScreen';

export interface ContentBlock { type: string; [key: string]: any }
type Look = { ink: string; soft: string; size: number; leading: number };
const textOf = (value: any): string => typeof value === 'string' ? value : value?.text || value?.content || '';
const list = (value: any): any[] => Array.isArray(value) ? value : [];
/** **Two stars** around words make them bold. */
const rich = (value: any) => textOf(value).split(/(\*\*[^*]+\*\*)/g).map((part, index) => part.startsWith('**') && part.endsWith('**') && part.length > 4 ? <Text key={index} style={{ fontWeight: '700' }}>{part.slice(2, -2)}</Text> : part);

function Words({ look, children, style }: { look: Look; children: React.ReactNode; style?: any }) { return <Text style={[{ color: look.ink, fontSize: look.size, lineHeight: look.leading }, style]}>{children}</Text>; }
function Title({ look, small, children }: { look: Look; small?: boolean; children: React.ReactNode }) { const size = Math.round(look.size * (small ? 1.12 : 1.35)); return <Text accessibilityRole="header" style={{ color: look.ink, fontSize: size, lineHeight: Math.round(size * 1.28), fontWeight: '700', letterSpacing: -0.3, marginTop: small ? 14 : 20, marginBottom: 10 }}>{children}</Text>; }
function PlaceCard({ id, look }: { id: string; look: Look }) {
  const navigation = useNavigation<any>(), word = useCatalogCopy(), [place, setPlace] = useState<any>(null);
  useEffect(() => { let live = true; setPlace(null); if (id) placesById(supabase, [id]).then(found => { if (live) setPlace(found.get(id) || null); }).catch(error => console.warn('[article place]', error)); return () => { live = false; }; }, [id]);
  if (!place) return null;
  const { name, category, where, photo } = placeSummary(place);
  return <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('PlaceDetails', { placeId: place.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 20, backgroundColor: look.soft, marginVertical: 14 }}><View style={{ width: 64, height: 64, borderRadius: 14, overflow: 'hidden', backgroundColor: look.soft, alignItems: 'center', justifyContent: 'center' }}>{photo ? <Image source={{ uri: photo }} style={{ width: 64, height: 64 }} /> : <Ionicons name="location-outline" size={24} color={look.ink} />}</View><View style={{ flex: 1 }}><Text style={{ color: look.ink, fontSize: 17, lineHeight: 22, fontWeight: '600' }}>{name}</Text><Text style={{ color: look.ink, opacity: 0.75, fontSize: 15, lineHeight: 21, marginTop: 2 }}>{[category && word(category), where].filter(Boolean).join(' · ')}</Text></View><Ionicons name="chevron-forward" size={18} color={look.ink} /></TouchableOpacity>;
}
function Checklist({ block, look }: { block: ContentBlock; look: Look }) {
  const [done, setDone] = useState<string[]>([]);
  return <View style={{ marginVertical: 14 }}>{!!block.title && <Title look={look} small>{block.title}</Title>}{list(block.items).map((item, index) => { const key = String(item?.id || index), on = done.includes(key); return <TouchableOpacity key={key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setDone(on ? done.filter(value => value !== key) : [...done, key])} style={{ flexDirection: 'row', gap: 12, minHeight: 44, paddingVertical: 9 }}><Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={look.ink} /><Words look={look} style={[{ flex: 1 }, on && { textDecorationLine: 'line-through', opacity: 0.7 }]}>{rich(item)}</Words></TouchableOpacity>; })}</View>;
}
function Plan({ title, items, look }: { title?: string; items: any[]; look: Look }) {
  const copy = useReleaseCopy(), navigation = useNavigation<any>();
  return <View style={{ marginVertical: 14 }}>{!!title && <Title look={look} small>{title}</Title>}<View style={{ borderRadius: 20, backgroundColor: look.soft, paddingHorizontal: 18 }}>{items.map((item, index) => <View key={index} style={{ paddingVertical: 14, borderTopWidth: index ? 1 : 0, borderTopColor: look.soft }}>{!!item?.time && <Text style={{ color: look.ink, opacity: 0.75, fontSize: 15, lineHeight: 21 }}>{item.time}</Text>}<Words look={look} style={{ fontWeight: '600' }}>{item?.title || item?.activity || textOf(item)}</Words>{!!item?.description && <Words look={look} style={{ marginTop: 4 }}>{item.description}</Words>}{!!item?.place_id && <TouchableOpacity accessibilityRole="button" onPress={() => navigation.navigate('PlaceDetails', { placeId: item.place_id })} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}><Text style={{ color: look.ink, fontSize: 16, fontWeight: '600', textDecorationLine: 'underline' }}>{copy('Open the place')}</Text></TouchableOpacity>}</View>)}</View></View>;
}

export const ContentBlockRenderer: React.FC<{ blocks: ContentBlock[]; textColor?: string; fontSize?: number; lineHeight?: number }> = ({ blocks, textColor, fontSize = 17, lineHeight }) => {
  const copy = useReleaseCopy(), c = useStepColors(), ink = textColor || c.text, look: Look = { ink, soft: /^#[0-9a-f]{6}$/i.test(ink) ? `${ink}12` : c.soft, size: fontSize, leading: lineHeight || Math.round(fontSize * 1.6) };
  if (!blocks?.length) return null;
  const items = (block: ContentBlock, numbered: boolean, key: number) => <View key={key} style={{ marginBottom: 14, gap: 7 }}>{list(block.items).map((item, index) => <View key={index} style={{ flexDirection: 'row', gap: 10 }}><Words look={look} style={{ minWidth: numbered ? 24 : 12, fontWeight: '600' }}>{numbered ? `${index + 1}.` : '•'}</Words><Words look={look} style={{ flex: 1 }}>{rich(item)}</Words></View>)}</View>;
  const render = (block: ContentBlock, key: number): React.ReactNode => {
    switch (block?.type) {
      case 'heading': return <Title key={key} look={look} small={Number(block.level) >= 3}>{textOf(block)}</Title>;
      case 'image': return block.url ? <View key={key} style={{ marginVertical: 16 }}><Image accessibilityLabel={block.alt || undefined} source={{ uri: getCoverImageUrl(block.url) }} style={{ width: '100%', height: 220, borderRadius: 20, backgroundColor: look.soft }} />{!!block.caption && <Text style={{ color: ink, opacity: 0.75, fontSize: 15, lineHeight: 21, marginTop: 8 }}>{block.caption}</Text>}</View> : null;
      case 'bullet_list': return items(block, false, key);
      case 'numbered_list': return items(block, true, key);
      case 'list': return items(block, block.style === 'ordered', key);
      case 'place_card': return <PlaceCard key={key} id={block.place_id} look={look} />;
      case 'itinerary': return <View key={key}>{!!block.title && <Title look={look}>{block.title}</Title>}{list(block.days).map((day, index) => <Plan key={index} look={look} title={[day.day_number && copy('Day {{n}}').replace('{{n}}', String(day.day_number)), day.title].filter(Boolean).join(' · ')} items={list(day.items)} />)}</View>;
      case 'itinerary_day': return <Plan key={key} look={look} title={block.title} items={list(block.items)} />;
      case 'callout': case 'tip_box': { const title = block.title || (block.style === 'warning' ? copy('Heads Up') : ''); return <View key={key} style={{ marginVertical: 14, padding: 17, borderRadius: 20, backgroundColor: look.soft }}>{!!title && <Words look={look} style={{ fontWeight: '700', marginBottom: 4 }}>{title}</Words>}<Words look={look}>{rich(block)}</Words></View>; }
      case 'checklist': return <Checklist key={key} block={block} look={look} />;
      case 'quote': return <View key={key} style={{ marginVertical: 16 }}><Words look={look} style={{ fontSize: Math.round(look.size * 1.12), lineHeight: Math.round(look.leading * 1.1) }}>“{textOf(block)}”</Words>{!!block.author && <Text style={{ color: ink, opacity: 0.75, fontSize: 15, marginTop: 6 }}>{block.author}</Text>}</View>;
      case 'divider': return <View key={key} style={{ height: 1, backgroundColor: ink, opacity: 0.15, marginVertical: 22 }} />;
      default: return textOf(block) ? <Words key={key} look={look} style={{ marginBottom: 14 }}>{rich(block)}</Words> : null; // A kind we do not know yet still shows its words.
    }
  };
  return <View>{blocks.map(render)}</View>;
};
export default ContentBlockRenderer;
