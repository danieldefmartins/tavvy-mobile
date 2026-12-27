/** A mobile business that has no full Tavvy page yet. The rest go straight to their place page. */
import React, { useEffect } from 'react';
import { Image, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useCatalogCopy } from '../hooks/useCatalogCopy';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { safeBusinessUrl } from '../lib/onthego';
import { useOnTheGoDetails } from '../lib/useOnTheGoDetails';
import { OnTheGoStatusContent } from './OnTheGoStatus';
import { Hint, Main, Note, StepScreen, Title, useStepColors } from './steps/StepScreen';

/** The place page owns reviews, menu and stories; never pass a tavvy_places ID as a places ID. */
export default function OnTheGoBusinessDetails({ id, onClose }: { id: string; onClose: () => void }) {
  const navigation = useNavigation<any>(), copy = useReleaseCopy(), word = useCatalogCopy(), c = useStepColors(), state = useOnTheGoDetails({ tavvyPlaceId: id }), place = state.data?.place, full = place?.canonical_place_id;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (full) { onClose(); navigation.navigate('PlaceDetails', { placeId: full, mobileBusinessId: id }); } }, [full, id]);
  const photos = [...new Set([place?.cover_image_url, ...(place?.photos || [])].map(url => safeBusinessUrl(url)).filter((url): url is string => !!url))], photo = (url: string) => <Image key={url} source={{ uri: url }} style={{ width: '100%', height: 240, borderRadius: 22, marginBottom: 18 }} />;
  return <StepScreen step={0} of={0} scrollKey={id} onBack={onClose}>
    {state.loading || full ? <Hint>{copy('Loading…')}</Hint> : state.error ? <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Main text={copy('Try again')} onPress={state.retry} /></>
      : !place ? <><Title>{copy('This business is no longer here')}</Title><Main text={copy('See who is out')} onPress={onClose} /></>
      : <>{!!photos[0] && photo(photos[0])}<Title kicker={word(place.tavvy_subcategory || place.tavvy_category || 'Mobile Services')}>{place.name}</Title>{!!place.description && <Text style={{ color: c.text, fontSize: 17, lineHeight: 25 }}>{place.description}</Text>}<OnTheGoStatusContent data={state.data!} loadMore={state.loadMore} />{photos.slice(1).map(photo)}</>}
  </StepScreen>;
}
