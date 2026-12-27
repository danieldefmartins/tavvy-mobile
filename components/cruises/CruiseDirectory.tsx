/** Cruise ships: search by ship or cruise line, tap a line, or open the filters. Same as the website. */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { CruiseShipDetail, visibleCruisePhoto } from '../../lib/cruises/catalog';
import { CruiseDirectoryFilters, EMPTY_CRUISE_FILTERS } from '../../lib/cruises/directoryState';
import { orderedCruiseLines } from '../../lib/cruises/lineBrands';
import { searchCruiseShips, getCruiseOperators, getFeaturedCruiseShips, CruiseOperator } from '../../lib/cruises/service';
import { Chip, Chips, Field, Heading, Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from '../steps/StepScreen';
import LineLogo from './LineLogo';
import { SHIP_GUESTS, SHIP_KIND, SHIP_SIZE, SHIP_STATUS, SHIP_YEAR } from './words';

const entries = <T extends string>(words: Record<T, string>) => Object.entries(words) as [T, string][];
export default function CruiseDirectory({ onBack }: { onBack: () => void }) {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), c = useStepColors();
  const [filters, setFilters] = useState<CruiseDirectoryFilters>(EMPTY_CRUISE_FILTERS), [rows, setRows] = useState<CruiseShipDetail[]>([]), [featured, setFeatured] = useState<CruiseShipDetail[]>([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState(false), [more, setMore] = useState(false), [offset, setOffset] = useState(0), [retry, setRetry] = useState(0);
  const [operators, setOperators] = useState<CruiseOperator[]>([]), [operatorError, setOperatorError] = useState(false), [open, setOpen] = useState(false), [lineQuery, setLineQuery] = useState('');
  const [draft, setDraft] = useState<CruiseDirectoryFilters>(EMPTY_CRUISE_FILTERS);
  const insets = useSafeAreaInsets(), filterButton = useRef<any>(null), filterTitle = useRef<any>(null), lineStrip = useRef<ScrollView>(null);
  const { query, kind, status, operatorId, length, year, audience } = filters;
  useEffect(() => { if (operatorId) { const index = orderedCruiseLines(operators).findIndex(item => item.id === operatorId); if (index >= 0) lineStrip.current?.scrollTo({ x: Math.max(0, (index + 1) * 110 - 60), animated: false }); } }, [operatorId, operators]);
  useEffect(() => { let active = true; setOperatorError(false); getCruiseOperators().then(value => { if (active) setOperators(value); }).catch(() => { if (active) setOperatorError(true); }); return () => { active = false; }; }, [retry]);
  useEffect(() => {
    let active = true; setLoading(true); setError(false);
    const timer = setTimeout(() => void searchCruiseShips({ query, kind: kind || undefined, status, operatorId, length, year, audience, offset })
      .then(result => { if (active) { setRows(old => offset ? [...old.slice(0, offset), ...result.ships] : result.ships); setMore(result.hasMore); } })
      .catch(() => { if (active) setError(true); }).finally(() => { if (active) setLoading(false); }), 200);
    return () => { active = false; clearTimeout(timer); };
  }, [query, kind, status, operatorId, length, year, audience, offset, retry]);
  // Our own picks are an extra: if they do not load, the full list below still does.
  useEffect(() => { let active = true; setFeatured([]); getFeaturedCruiseShips({ query, kind: kind || undefined, status, operatorId, length, year, audience }).then(value => { if (active) setFeatured(value); }).catch(() => {}); return () => { active = false; }; }, [query, kind, status, operatorId, length, year, audience, retry]);
  const change = (next: Partial<CruiseDirectoryFilters>) => { const value = { ...filters, ...next }; if ((Object.keys(value) as (keyof CruiseDirectoryFilters)[]).every(key => value[key] === filters[key])) return; setRows([]); setFeatured([]); setOffset(0); setMore(false); setFilters(value); };
  const focus = (ref: React.RefObject<any>) => { const node = findNodeHandle(ref.current); if (node) AccessibilityInfo.setAccessibilityFocus(node); };
  const closeFilters = () => { Keyboard.dismiss(); setOpen(false); focus(filterButton); };
  const applyFilters = () => { change({ kind: draft.kind, status: draft.status, operatorId: draft.operatorId, length: draft.length, year: draft.year, audience: draft.audience }); closeFilters(); };
  const lineName = (id: string) => operators.find(item => item.id === id)?.name || copy('Cruise line');
  const chips: { key: string; label: string; clear: Partial<CruiseDirectoryFilters> }[] = [
    ...(operatorId ? [{ key: 'line', label: lineName(operatorId), clear: { operatorId: '' } }] : []),
    ...(kind ? [{ key: 'kind', label: copy(SHIP_KIND[kind]), clear: { kind: '' as const } }] : []),
    ...(status === 'announced' ? [{ key: 'status', label: copy(SHIP_STATUS.announced), clear: { status: 'operating' as const } }] : []),
    ...(length ? [{ key: 'size', label: copy(SHIP_SIZE[length]), clear: { length: '' as const } }] : []),
    ...(year ? [{ key: 'year', label: copy(SHIP_YEAR[year]), clear: { year: '' as const } }] : []),
    ...(audience ? [{ key: 'guests', label: copy(SHIP_GUESTS[audience]), clear: { audience: '' as const } }] : []),
  ];
  // A ship without a photo shows the logo of its cruise line.
  const renderShip = ({ ship }: CruiseShipDetail) => { const image = visibleCruisePhoto(ship); return <TouchableOpacity key={ship.id} accessibilityRole="button" onPress={() => navigation.navigate('UniverseLanding', { universeId: ship.universe_id })} style={[s.ship, { backgroundColor: c.panel }]}>
    {image ? <Image source={{ uri: image.url }} accessible={false} style={s.photo} /> : <LineLogo id={ship.operator_id} name={ship.operator_name} width={104} height={84} />}
    <View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 17, lineHeight: 22, fontWeight: '700' }}>{ship.name}</Text><Text style={{ color: c.muted, fontSize: 15, lineHeight: 21, marginTop: 2 }}>{ship.operator_name} · {copy(SHIP_KIND[ship.kind])}</Text>{ship.operating_status === 'announced' && <Text style={{ color: c.link, fontSize: 15, lineHeight: 21, fontWeight: '600' }}>{copy(SHIP_STATUS.announced)}</Text>}</View></TouchableOpacity>; };
  const picks = query.trim() ? [] : featured, picked = new Set(picks.map(item => item.ship.id)), others = rows.filter(item => !picked.has(item.ship.id));
  const choice = <K extends 'kind' | 'status' | 'length' | 'year' | 'audience'>(key: K, title: string, options: [CruiseDirectoryFilters[K], string][], hint?: string) => <View><Heading>{title}</Heading><Chips>{options.map(([id, label]) => <Chip key={id} text={copy(label)} on={draft[key] === id} onPress={() => setDraft(old => ({ ...old, [key]: id }))} />)}</Chips>{!!hint && <Hint>{hint}</Hint>}</View>;
  const looking = lineQuery.trim().toLocaleLowerCase(), lines = looking ? operators.filter(item => item.name.toLocaleLowerCase().includes(looking)) : operators.filter(item => item.id === draft.operatorId);
  return <StepScreen step={0} of={0} onBack={onBack}>
    <Title>{copy('Find a cruise ship')}</Title>
    <Field accessibilityLabel={copy('Ship or cruise line')} placeholder={copy('Ship or cruise line')} maxLength={160} value={query} onChangeText={value => change({ query: value })} returnKeyType="search" autoCorrect={false} />
    <View style={{ marginBottom: 16, flexDirection: 'row' }}><TouchableOpacity ref={filterButton} accessibilityRole="button" accessibilityLabel={copy('Filters')} accessibilityState={{ expanded: open }} onPress={() => { Keyboard.dismiss(); setDraft({ ...filters }); setLineQuery(''); setOpen(true); }} style={[s.filters, { backgroundColor: c.panel }]}><Ionicons name="options-outline" size={20} color={c.text} /><Text style={{ color: c.text, fontSize: 16 }}>{copy('Filters')}</Text></TouchableOpacity></View>
    {operators.length > 0 && <ScrollView ref={lineStrip} horizontal accessibilityLabel={copy('Cruise line')} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={s.strip} contentContainerStyle={{ gap: 6, paddingHorizontal: 16 }}>
      {[{ id: '', name: copy('All cruise lines') }, ...orderedCruiseLines(operators)].map(item => { const on = operatorId === item.id; return <TouchableOpacity key={item.id} accessibilityRole="button" accessibilityLabel={item.name} accessibilityState={{ selected: on }} onPress={() => change({ operatorId: item.id })} style={s.line}><View style={[s.ring, { borderColor: on ? c.link : 'transparent' }]}>{item.id ? <LineLogo id={item.id} name={item.name} width={78} height={66} /> : <View style={[s.all, { backgroundColor: c.panel }]}><Ionicons name="boat-outline" size={28} color={c.link} /></View>}</View><Text style={{ color: on ? c.link : c.text, fontSize: 15, lineHeight: 19, textAlign: 'center', fontWeight: on ? '700' : '400' }}>{item.name}</Text></TouchableOpacity>; })}</ScrollView>}
    {operatorError && <><Note>{copy('The cruise lines did not load. You can still search for a ship.')}</Note><Quiet text={copy('Try again')} onPress={() => setRetry(value => value + 1)} /></>}
    {chips.length > 0 && <View style={{ marginTop: 14 }}><Chips>{chips.map(chip => <TouchableOpacity key={chip.key} accessibilityRole="button" accessibilityLabel={copy('Take away {{name}}').replace('{{name}}', () => chip.label)} onPress={() => change(chip.clear)} style={[s.chosen, { backgroundColor: c.panel }]}><Text style={{ color: c.text, fontSize: 16, flexShrink: 1 }}>{chip.label}</Text><Ionicons name="close" size={18} color={c.muted} /></TouchableOpacity>)}<TouchableOpacity accessibilityRole="button" onPress={() => change(EMPTY_CRUISE_FILTERS)} style={s.clear}><Text style={{ color: c.link, fontSize: 16, fontWeight: '700' }}>{copy('Clear all')}</Text></TouchableOpacity></Chips></View>}
    {picks.length > 0 && <View><Heading>{copy('Picked by Tavvy')}</Heading>{picks.map(renderShip)}</View>}
    {error ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => setRetry(value => value + 1)} /></>
      : <>{others.length > 0 && <View><Heading>{copy(picks.length ? 'More ships' : 'Ships')}</Heading>{others.map(renderShip)}</View>}
        {loading ? <Hint>{copy('Loading…')}</Hint> : !rows.length ? <><Note>{copy('No ship matches that. Take away a filter or try another name.')}</Note><Main text={copy('Show all ships')} onPress={() => change(EMPTY_CRUISE_FILTERS)} /></>
          : more && <Quiet text={copy('Show more')} onPress={() => setOffset(rows.length)} />}</>}
    {open && <Modal transparent visible animationType="slide" onRequestClose={closeFilters} onShow={() => focus(filterTitle)}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[s.modal, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}><TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Close')} onPress={closeFilters} style={StyleSheet.absoluteFill} />
      <View accessibilityViewIsModal onAccessibilityEscape={closeFilters} style={[s.sheet, { backgroundColor: c.bg, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={s.top}><Text ref={filterTitle} accessible accessibilityRole="header" style={{ color: c.text, fontSize: 22, fontWeight: '700' }}>{copy('Filters')}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel={copy('Close')} onPress={closeFilters} style={[s.close, { backgroundColor: c.panel }]}><Ionicons name="close" size={22} color={c.text} /></TouchableOpacity></View>
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 }}>
          {choice('kind', copy('Kind of cruise'), [['', 'All'], ...entries(SHIP_KIND)])}
          <Heading>{copy('Cruise line')}</Heading><Field accessibilityLabel={copy('Find a cruise line')} placeholder={copy('Find a cruise line')} value={lineQuery} onChangeText={setLineQuery} autoCorrect={false} />
          <Chips><Chip text={copy('All cruise lines')} on={!draft.operatorId} onPress={() => setDraft(old => ({ ...old, operatorId: '' }))} />{lines.map(item => <Chip key={item.id} text={item.name} on={draft.operatorId === item.id} onPress={() => setDraft(old => ({ ...old, operatorId: item.id }))} />)}</Chips>
          {!!looking && !lines.length && <Hint>{copy('Nothing matches that. Try another word.')}</Hint>}
          {choice('audience', copy('Good for'), [['', 'Everyone'], ...entries(SHIP_GUESTS)], copy('Families: the cruise line has a program for kids. Adults only: age 18 and up.'))}
          {choice('length', copy('Ship size'), [['', 'Any size'], ...entries(SHIP_SIZE)], copy('Small ships are under 150 meters long. Large ships are over 250 meters.'))}
          {choice('year', copy('Year built'), [['', 'Any year'], ...entries(SHIP_YEAR)])}
          {choice('status', copy('Is it sailing?'), entries(SHIP_STATUS))}
        </ScrollView>
        <View style={{ paddingHorizontal: 20 }}><Main text={copy('Show ships')} onPress={applyFilters} /><Quiet text={copy('Clear all')} onPress={() => { setDraft({ ...EMPTY_CRUISE_FILTERS, query }); setLineQuery(''); }} /></View>
      </View></KeyboardAvoidingView></Modal>}
  </StepScreen>;
}
const s = StyleSheet.create({
  filters: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 17, borderRadius: 22 }, strip: { marginHorizontal: -20, flexGrow: 0 }, line: { width: 104, alignItems: 'center', gap: 6 }, ring: { borderWidth: 2, borderRadius: 21, padding: 3 }, all: { width: 78, height: 66, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  chosen: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, maxWidth: '100%', paddingHorizontal: 17, borderRadius: 22 }, clear: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  ship: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 20, marginBottom: 10 }, photo: { width: 104, height: 84, borderRadius: 14 },
  modal: { flex: 1, backgroundColor: 'rgba(0,0,0,.5)', justifyContent: 'flex-end', alignItems: 'center' }, sheet: { width: '100%', maxWidth: 600, maxHeight: '90%', borderTopLeftRadius: 26, borderTopRightRadius: 26, overflow: 'hidden' }, top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 14 }, close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
