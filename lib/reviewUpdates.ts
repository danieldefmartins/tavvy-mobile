import { DeviceEventEmitter } from 'react-native';

const REVIEW_SAVED = 'tavvy:review-saved';

/** Tell open screens that a place's reviews changed, so none keeps showing old numbers. */
export function announceReviewSaved(placeId: string) { DeviceEventEmitter.emit(REVIEW_SAVED, placeId); }

/** Returns the cleanup function, ready to be returned from useEffect. */
export function onReviewSaved(listener: (placeId: string) => void): () => void {
  const subscription = DeviceEventEmitter.addListener(REVIEW_SAVED, listener);
  return () => subscription.remove();
}
