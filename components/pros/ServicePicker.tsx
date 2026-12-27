/** The one list of services, so a customer's words and a pro's words are always the same. */
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useCatalogCopy } from '../../hooks/useCatalogCopy';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { supabase } from '../../lib/supabaseClient';
import { Chip, Chips, Field, Heading, Note, Quiet, useStepColors } from '../steps/StepScreen';

export type Service = { id: string; name: string; slug?: string; parent_id: string | null };
export default function ServicePicker({ value, onPick, onReady }: { value?: string; onPick: (service: Service) => void; onReady?: () => void }) {
  const copy = useReleaseCopy(), word = useCatalogCopy(), c = useStepColors(), [services, setServices] = useState<Service[]>([]), [failed, setFailed] = useState(false), [retry, setRetry] = useState(0), [search, setSearch] = useState('');
  useEffect(() => {
    let active = true; setFailed(false);
    supabase.from('service_categories').select('id, name, slug, parent_id').eq('is_active', true).order('display_order', { ascending: true }).order('name', { ascending: true })
      .then(({ data, error }) => { if (!active) return; if (error || !data) setFailed(true); else { setServices(data as Service[]); onReady?.(); } });
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retry]);
  const groups = useMemo(() => { const words = search.trim().toLowerCase(); return services.filter(item => !item.parent_id).map(parent => ({ parent, items: services.filter(item => item.parent_id === parent.id && (!words || `${item.name} ${parent.name} ${word(item.name)} ${word(parent.name)}`.toLowerCase().includes(words))) })).filter(group => group.items.length); }, [services, search, word]);
  return <><Field accessibilityLabel={copy('Search services')} placeholder={copy('Search services')} value={search} onChangeText={setSearch} style={{ marginBottom: -8 }} autoCorrect={false} />
    {failed && <><Note>{copy('Services could not be loaded.')}</Note><Quiet text={copy('Try again')} onPress={() => setRetry(n => n + 1)} /></>}
    {!failed && !services.length && <ActivityIndicator color={c.accent} style={{ marginTop: 40 }} />}
    {groups.map(({ parent, items }) => <View key={parent.id}><Heading>{word(parent.name)}</Heading><Chips>{items.map(item => <Chip key={item.id} text={word(item.name)} on={value === item.id} onPress={() => onPick(item)} />)}</Chips></View>)}</>;
}
