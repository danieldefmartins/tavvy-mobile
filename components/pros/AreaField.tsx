import React, { useEffect, useRef, useState } from 'react';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { FoundAddress, searchArea } from '../../lib/geoSearch';
import { Field, Hint, Row } from '../steps/StepScreen';
/** City or ZIP. The person picks from the list, so the area is always a real one. */
export default function AreaField({ text, area, label, onChange }: { text: string; area: FoundAddress | null; label?: string; onChange: (text: string, area: FoundAddress | null) => void }) {
  const copy = useReleaseCopy(), [found, setFound] = useState<FoundAddress[]>([]), [none, setNone] = useState(false), typed = useRef(false);
  useEffect(() => {
    setNone(false); if (!typed.current || text.trim().length < 3 || text === area?.label) { setFound([]); return; }
    const stop = new AbortController(), timer = setTimeout(() => { searchArea(text, stop.signal).then(list => { setFound(list); setNone(!list.length); }).catch(() => { if (!stop.signal.aborted) { setFound([]); setNone(true); } }); }, 350);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [text, area]);
  return <><Field label={label} accessibilityLabel={copy('City or ZIP code')} placeholder={copy('City or ZIP code')} value={text} autoCorrect={false} onChangeText={value => { typed.current = true; onChange(value, null); }} />
    {found.map(item => <Row key={item.label} icon="location-outline" text={item.label} onPress={() => { setFound([]); onChange(item.label, item); }} />)}
    {!!found.length && <Hint>{copy('Pick your area from the list')}</Hint>}{none && <Hint>{copy('No match yet. Try the ZIP code.')}</Hint>}</>;
}
