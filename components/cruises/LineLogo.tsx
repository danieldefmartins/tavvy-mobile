/** The logo of a cruise line on its own colour, or its initials. Also stands in for a ship without a photo. */
import React, { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { cruiseLineBrand, cruiseLineInitials } from '../../lib/cruises/lineBrands';
import { CRUISE_LINE_LOGOS } from '../../lib/cruises/lineLogoAssets';
import { useStepColors } from '../steps/StepScreen';

export default function LineLogo({ id, name, width, height }: { id: string; name: string; width: number; height: number }) {
  const c = useStepColors(), [failed, setFailed] = useState(false), brand = failed ? undefined : cruiseLineBrand(id);
  useEffect(() => { setFailed(false); }, [id]);
  return <View style={{ width, height, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: brand ? brand.background : c.tint }}>{brand ? <Image source={CRUISE_LINE_LOGOS[id]} accessible={false} resizeMode="contain" style={{ width: width - 24, height: height - 24 }} onError={() => setFailed(true)} /> : <Text style={{ color: c.link, fontSize: 22, fontWeight: '600' }}>{cruiseLineInitials(name)}</Text>}</View>;
}
