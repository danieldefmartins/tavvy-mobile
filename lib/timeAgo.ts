/** "5 minutes ago", "yesterday", then a short date, in the reader's language. */
export function timeAgo(value: string, locale = 'en', now = Date.now()): string {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return '';
  // The phone's engine may not know relative times; a plain clock time or date is just as clear.
  if (typeof Intl.RelativeTimeFormat !== 'function') {
    const date = new Date(time), today = new Date(now).toDateString() === date.toDateString();
    return today ? date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }) : date.toLocaleDateString(locale, { month: 'short', day: 'numeric', ...(date.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' as const }) });
  }
  const minutes = Math.round((time - now) / 60000), words = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (Math.abs(minutes) < 1) return words.format(0, 'second');
  if (Math.abs(minutes) < 60) return words.format(minutes, 'minute');
  if (Math.abs(minutes) < 1440) return words.format(Math.round(minutes / 60), 'hour');
  if (Math.abs(minutes) < 10080) return words.format(Math.round(minutes / 1440), 'day');
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', ...(new Date(time).getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) }).format(time);
}
