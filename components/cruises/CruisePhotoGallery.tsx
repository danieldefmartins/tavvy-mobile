/** More photos of the ship. Nothing is shown when the photo at the top is the only one. */
import React, { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { useReleaseCopy } from '../../hooks/useReleaseCopy';
import { CruiseGalleryPhoto, galleryWithCover } from '../../lib/cruises/gallery';
import { getCruiseGallery } from '../../lib/cruises/service';
import { Heading, Note, Quiet, useStepColors } from '../steps/StepScreen';

export default function CruisePhotoGallery({ shipId, cover }: { shipId: string; cover: { url: string; alt: string } | null }) {
  const copy = useReleaseCopy(), c = useStepColors(), [photos, setPhotos] = useState<CruiseGalleryPhoto[]>([]), [error, setError] = useState(false), [retry, setRetry] = useState(0), [limit, setLimit] = useState(8);
  useEffect(() => { let active = true; setPhotos([]); setError(false); setLimit(8); getCruiseGallery(shipId).then(rows => { if (active) setPhotos(rows); }).catch(() => { if (active) setError(true); }); return () => { active = false; }; }, [shipId, retry]);
  const all = galleryWithCover(photos, cover), only = all.length === 1 && !!cover && all[0].url === cover.url && !all[0].caption;
  if (!error && (!all.length || only)) return null;
  return <View><Heading>{copy('Photos')}</Heading>
    {!only && all.slice(0, limit).map(photo => { const original = photos.find(item => item.id === photo.id); return <View key={photo.id} style={{ marginBottom: 12 }}><Image source={{ uri: photo.url }} accessibilityLabel={photo.alt || copy('Photo')} resizeMode="contain" style={{ width: '100%', aspectRatio: original ? original.width / original.height : 16 / 9, borderRadius: 20, backgroundColor: c.panel }} />{!!photo.caption && <Text style={{ color: c.muted, fontSize: 15, lineHeight: 21, marginTop: 6, marginHorizontal: 4 }}>{photo.caption}</Text>}</View>; })}
    {error && <><Note>{copy('Photos could not be loaded.')}</Note><Quiet text={copy('Try again')} onPress={() => setRetry(value => value + 1)} /></>}
    {all.length > limit && <Quiet text={copy('Show more')} onPress={() => setLimit(count => count + 8)} />}</View>;
}
