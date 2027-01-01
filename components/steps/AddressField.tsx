/** Pick a spot: where I am now, or type an address. Same as the website. */
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import * as Location from 'expo-location';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { addressAt, FoundAddress, searchAddress } from '../../lib/geoSearch';
import { Field, Hint, Main, Note, Row } from './StepScreen';

export default function AddressField({ onPick }: { onPick: (address: FoundAddress) => void }) {
  const copy = useReleaseCopy(), [text, setText] = useState(''), [found, setFound] = useState<FoundAddress[]>([]), [none, setNone] = useState(false), [locating, setLocating] = useState(false), [problem, setProblem] = useState(false);
  useEffect(() => {
    if (text.trim().length < 3) { setFound([]); setNone(false); return; }
    const stop = new AbortController(), wait = setTimeout(() => { searchAddress(text, stop.signal).then(list => { setFound(list); setNone(!list.length); }).catch(() => { if (!stop.signal.aborted) { setFound([]); setNone(true); } }); }, 350);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [text]);
  const locate = async () => {
    setProblem(false); setLocating(true);
    try { if ((await Location.requestForegroundPermissionsAsync()).status !== 'granted') throw new Error(); const { coords } = await Location.getCurrentPositionAsync({ mayShowUserSettingsDialog: false, accuracy: Location.Accuracy.High }); onPick(await addressAt(coords.latitude, coords.longitude)); }
    catch { setProblem(true); } finally { setLocating(false); }
  };
  return <><View style={{ marginTop: -20, marginBottom: 14 }}><Main text={copy(locating ? 'Finding you…' : 'Use where I am now')} disabled={locating} onPress={() => void locate()} />
    {problem && <Note>{copy('We could not find where you are. Type the address instead.')}</Note>}</View>
    <Field accessibilityLabel={copy('Or type an address')} placeholder={copy('Or type an address')} value={text} onChangeText={setText} autoCorrect={false} />
    {found.map(address => <Row key={address.label} icon="location-outline" text={address.label} onPress={() => onPick(address)} />)}
    {none && <Hint>{copy('We could not find that address. Try the street and town.')}</Hint>}</>;
}
