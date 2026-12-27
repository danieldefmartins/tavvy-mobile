/** One review as a card, and every review of a place, newest first. Same as the website. */
import React, { useEffect, useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { useReviewWord } from '../hooks/useCatalogCopy';
import { useReleaseCopy } from '../hooks/useReleaseCopy';
import i18n from '../i18n';
import { reviewDateLabel } from '../lib/placePresentation';
import { fetchReviewHistory, RecentReview } from '../lib/reviews';
import ContentSafetyActions from './ContentSafetyActions';
import { Hint, Main, Note, Quiet, StepScreen, Title, useStepColors } from './steps/StepScreen';

const GROUPS = [['best_for', 'Good', '#0A7F87', '#58D9DE'], ['vibe', 'Feels like', '#6c2496', '#d9a8f5'], ['heads_up', 'Know before you go', '#9A5B00', '#F5B84D']] as const;
export function ReviewCard({ review, onSignIn }: { review: RecentReview & { note?: string | null }; onSignIn?: () => void }) {
  const c = useStepColors(), copy = useReleaseCopy(), said = useReviewWord(), words = review.text || review.note, dark = c.text.toLowerCase().startsWith('#f');
  return <View style={{ backgroundColor: c.panel, borderRadius: 18, padding: 16, marginBottom: 10 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}><Text style={{ flex: 1, color: c.text, fontSize: 16, fontWeight: '700' }}>{review.name === 'Tavvy member' ? copy(review.name) : review.name}</Text><Text style={{ color: c.muted, fontSize: 14 }}>{review.isEdit ? `${copy('Edited')} · ` : ''}{reviewDateLabel(review.createdAt, review.dateSource, i18n.language)}</Text></View>
    {!!words && <Text style={{ color: c.text, fontSize: 17, lineHeight: 25, marginTop: 8 }}>{words}</Text>}
    {GROUPS.map(([kind, title, light, night]) => { const labels = Array.from(new Set(review.signals.filter(signal => signal.category === kind).map(signal => said(signal.label)))); return !!labels.length && <View key={kind} style={{ marginTop: 10 }}><Text style={{ color: dark ? night : light, fontSize: 14, fontWeight: '700' }}>{said(title)}</Text><Text style={{ color: c.text, fontSize: 16, lineHeight: 23, marginTop: 2 }}>{labels.join(', ')}</Text></View>; })}
    <ContentSafetyActions compact kind="place_review" contentId={review.reviewId} onSignIn={onSignIn} />
  </View>;
}
type Rows = Awaited<ReturnType<typeof fetchReviewHistory>>['reviews'];
export default function PlaceReviewHistory({ visible, placeId, placeName, version, onClose, onSignIn }: { visible: boolean; placeId: string; placeName: string; version: number; onClose: () => void; onSignIn: () => void }) {
  const copy = useReleaseCopy(), { user } = useAuth(), [page, setPage] = useState(0), [retry, setRetry] = useState(0), [rows, setRows] = useState<Rows>([]), [total, setTotal] = useState(0), [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => { setPage(0); }, [placeId, version, visible]);
  useEffect(() => {
    if (!visible || !placeId) return; let active = true; setState('loading'); if (!page) setRows([]);
    fetchReviewHistory(placeId, page).then(result => { if (!active) return; const id = (row: Rows[number]) => row.historyEntryId || row.reviewId; setTotal(result.total); setRows(before => { const seen = new Set(page ? before.map(id) : []); return [...(page ? before : []), ...result.reviews.filter(row => !seen.has(id(row)))]; }); setState('ready'); }).catch(() => { if (active) setState('error'); });
    return () => { active = false; };
  }, [visible, placeId, page, retry, version, user?.id]);
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><StepScreen step={0} of={0} onBack={onClose}><Title>{placeName}</Title>
    {rows.map(row => <ReviewCard key={row.historyEntryId || row.reviewId} review={row} onSignIn={onSignIn} />)}
    {state === 'loading' && <Hint>{copy('Loading…')}</Hint>}
    {state === 'error' && <><Note>{copy('We could not load this. Check your internet and try again.')}</Note><Quiet text={copy('Try again')} onPress={() => setRetry(retry + 1)} /></>}
    {state === 'ready' && !rows.length && <Note>{copy('No reviews yet. Yours can be the first.')}</Note>}
    {state === 'ready' && (page + 1) * 20 < total && <Main text={copy('Show more')} onPress={() => setPage(page + 1)} />}
  </StepScreen></Modal>;
}
