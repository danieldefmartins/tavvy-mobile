import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import PlaceReviewGrid from './PlaceReviewGrid';
import { useThemeContext } from '../contexts/ThemeContext';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import { loadReviewSummaries } from '../lib/reviewSummaryLoader';
import { onReviewSaved } from '../lib/reviewUpdates';
import { buildPlaceReviewSummary, PlaceReviewSummary } from '../lib/placeReviewSummary';

/** The same short answer as every other place, from the ride's recent reviews. */
export default function RideReviews({ id, subcategory }: { id: string; subcategory?: string }) {
  const navigation = useNavigation<any>();
  const { theme } = useThemeContext();
  const copy = useReleaseCopy();
  const subject = { id, category: 'attraction', subcategory };
  const [version, setVersion] = useState(0);
  const [summary, setSummary] = useState<PlaceReviewSummary>(() => buildPlaceReviewSummary(null, subject, 'loading'));
  useEffect(() => onReviewSaved(placeId => { if (placeId === id) setVersion(value => value + 1); }), [id]);
  useEffect(() => {
    let current = true;
    void loadReviewSummaries([subject]).then(result => { if (current) setSummary(result[id]); });
    return () => { current = false; };
  }, [id, subcategory, version]);
  const seeAll = () => navigation.navigate('PlaceDetails', { placeId: id });
  return <PlaceReviewGrid mode="answer" summary={summary} onOpen={seeAll} action={<TouchableOpacity accessibilityRole="button" onPress={seeAll} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: theme.text, fontSize: 14 }}>{copy('See experiences')} →</Text></TouchableOpacity>} />;
}
