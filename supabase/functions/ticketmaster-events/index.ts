// Looks up public Ticketmaster events so the key stays on the server.
// Only a location search or one event ID is allowed; nothing else is passed on.
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Content-Type': 'application/json' };
const reply = (body: unknown, status = 200, age = 0) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Cache-Control': age ? `public, max-age=${age}` : 'no-store' } });
const saved = new Map<string, { at: number; body: unknown }>();
const DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'GET') return reply({ error: 'Not allowed' }, 405);
  const key = Deno.env.get('TICKETMASTER_API_KEY');
  if (!key) return reply({ error: 'Not set up' }, 503);
  const ask = new URL(req.url).searchParams, id = ask.get('id');
  let path: string; const send = new URLSearchParams();
  if (id) {
    if (!/^[A-Za-z0-9_-]{1,200}$/.test(id)) return reply({ error: 'Bad event' }, 400);
    path = `events/${id}.json`;
  } else {
    const lat = Number(ask.get('lat') || NaN), lng = Number(ask.get('lng') || NaN), radius = Math.round(Number(ask.get('radius') || 50));
    if (!(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180) || !(radius >= 1 && radius <= 200)) return reply({ error: 'Bad location' }, 400);
    path = 'events.json';
    // Rounded to about half a mile, so neighbours share one lookup.
    send.set('latlong', `${lat.toFixed(2)},${lng.toFixed(2)}`); send.set('radius', String(radius)); send.set('unit', 'miles'); send.set('size', '50'); send.set('sort', 'date,asc');
    for (const [from, to] of [['start', 'startDateTime'], ['end', 'endDateTime']]) {
      const value = ask.get(from); if (!value) continue;
      if (!DATE.test(value)) return reply({ error: 'Bad date' }, 400);
      send.set(to, value.slice(0, 14) + '00:00Z');
    }
  }
  const name = `${path}?${send}`, known = saved.get(name);
  if (known && Date.now() - known.at < 15 * 60000) return reply(known.body, 200, 900);
  try {
    send.set('apikey', key);
    const answer = await fetch(`https://app.ticketmaster.com/discovery/v2/${path}?${send}`, { signal: AbortSignal.timeout(12000), redirect: 'error' });
    if (!answer.ok) { await answer.body?.cancel(); return reply({ error: 'Events are not available', status: answer.status }, answer.status === 404 ? 404 : 502); }
    const body = await answer.json();
    if (saved.size > 300) saved.clear();
    saved.set(name, { at: Date.now(), body });
    return reply(body, 200, 900);
  } catch { return reply({ error: 'Events are not available' }, 502); }
});
