/** Every city we have a page for. The ones we picked come first, then the biggest. */
import React, { useEffect, useMemo, useState } from 'react';
import PlaceRow from '../components/PlaceRow';
import { withScreenErrorBoundary } from '../components/ScreenErrorBoundary';
import { Field, Hint, Main, Note, Quiet, StepScreen, Title } from '../components/steps/StepScreen';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { CityRecord, loadActiveCities, matchesCity } from '../lib/cities';
import { getThumbnailUrl } from '../lib/imageUtils';
import { supabase } from '../lib/supabaseClient';

function CitiesBrowseScreen({ navigation }: { navigation: any }) {
  const copy = useReleaseCopy(), [cities, setCities] = useState<CityRecord[] | null>(null), [failed, setFailed] = useState(false), [retry, setRetry] = useState(0), [text, setText] = useState(''), [shown, setShown] = useState(20);
  useEffect(() => {
    let active = true; setFailed(false); setCities(null);
    loadActiveCities(supabase).then(rows => { if (active) setCities([...rows.filter(city => city.is_featured), ...rows.filter(city => !city.is_featured)]); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [retry]);
  const visible = useMemo(() => (cities || []).filter(city => !text.trim() || matchesCity(city, text)), [cities, text]);
  return <StepScreen step={0} of={0} onBack={() => navigation.goBack()}>
    <Title>{copy('Get to know a new city.')}</Title>
    {failed ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => setRetry(value => value + 1)} /></>
      : !cities ? <Hint>{copy('Loading…')}</Hint>
      : !cities.length ? <Note>{copy('There are no cities here yet.')}</Note>
      : <>{cities.length > 6 && <Field accessibilityLabel={copy('City, state or country')} placeholder={copy('City, state or country')} value={text} onChangeText={value => { setText(value); setShown(20); }} returnKeyType="search" autoCorrect={false} />}
        {visible.slice(0, shown).map(city => <PlaceRow key={city.id} name={city.name} photo={getThumbnailUrl(city.cover_image_url || city.thumbnail_image_url)} line={[...new Set([city.state || city.region, city.country].filter(Boolean))].join(', ')} onPress={() => navigation.navigate('CityDetails', { cityId: city.id, cityName: city.name })} />)}
        {visible.length > shown && <Quiet text={copy('Show more')} onPress={() => setShown(shown + 20)} />}
        {!visible.length && <><Note>{copy('Nothing matches that. Try another word.')}</Note><Main text={copy('Show all cities')} onPress={() => setText('')} /></>}</>}
  </StepScreen>;
}
export default withScreenErrorBoundary(CitiesBrowseScreen, 'CitiesBrowseScreen');
