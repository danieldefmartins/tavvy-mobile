// Runs the real safety migrations plus 202701010001 in a Postgres that lives in memory. Needs PGlite: PGLITE_MODULE=/path/to/@electric-sql/pglite/dist/index.cjs
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..'), sql = name => fs.readFileSync(path.join(root, 'supabase/migrations', name), 'utf8');
let PGlite; try { ({ PGlite } = require(process.env.PGLITE_MODULE || '@electric-sql/pglite')); } catch { /* skipped below */ }
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ANA = id(1), PRO = id(2), OUT = id(3), PROVIDER = id(10), REQUEST = id(11), MATCH = id(12), THREAD = id(13), CARD = id(14), DIGITAL = id(15), REVIEW = id(16);
const GROUND = `
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY, deleted_at timestamptz, banned_until timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$SELECT current_setting('test.role',true)$$;
GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
CREATE TABLE profiles(user_id uuid, display_name text, username text);
CREATE TABLE blocked_users(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), blocker_id uuid, blocked_id uuid, created_at timestamptz DEFAULT now(), UNIQUE(blocker_id,blocked_id));
CREATE TABLE place_reviews(id uuid, user_id uuid, place_id uuid, status text); CREATE TABLE place_stories(id uuid, user_id uuid, place_id uuid, status text, expires_at timestamptz, story_kind text, is_permanent boolean);
CREATE TABLE universe_reviews(id uuid, user_id uuid, universe_id uuid, text text); CREATE TABLE event_reviews(id uuid, user_id uuid, status text, public_note text); CREATE TABLE civic_questions(id uuid, user_id uuid, card_id uuid, is_visible boolean, status text, question_text text);
CREATE TABLE digital_cards(id uuid, user_id uuid, full_name text, slug text, is_published boolean, is_active boolean);
CREATE TABLE review_reports(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), review_id text, place_id text, reporter_id uuid, reason text, status text, created_at timestamptz DEFAULT now(), updated_at timestamptz);
CREATE TABLE place_photos(id uuid, user_id uuid, uploaded_by uuid, place_id uuid, status text); CREATE TABLE ecard_endorsements(id uuid, endorser_id uuid, card_id uuid, card_owner_id uuid, status text, public_note text, created_at timestamptz); CREATE TABLE ecard_endorsement_signals(endorsement_id uuid);
CREATE FUNCTION cruise_universe_is_public(uuid) RETURNS boolean LANGUAGE sql AS 'SELECT true';
CREATE TABLE pro_providers(id uuid PRIMARY KEY, user_id uuid); CREATE TABLE project_requests(id uuid PRIMARY KEY, user_id uuid); CREATE TABLE pro_request_matches(id uuid PRIMARY KEY, request_id uuid, pro_id uuid);
CREATE TABLE pro_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), match_id uuid, sender_id uuid, sender_type text, content text, created_at timestamptz DEFAULT clock_timestamp());
CREATE TABLE ecard_threads(id uuid PRIMARY KEY, card_id uuid, card_owner_id uuid, sender_id uuid); CREATE TABLE ecard_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), thread_id uuid, sender_id uuid, content text, created_at timestamptz DEFAULT clock_timestamp());
CREATE TABLE pro_cards(id uuid PRIMARY KEY, pro_id uuid, company_name text, tagline text, about_text text, profile_photo_url text, is_published boolean);
ALTER TABLE pro_cards ENABLE ROW LEVEL SECURITY; CREATE POLICY see ON pro_cards FOR SELECT USING(is_published); GRANT SELECT ON pro_cards TO anon,authenticated;
SET check_function_bodies=off;`;
const ROWS = `INSERT INTO auth.users(id) VALUES('${ANA}'),('${PRO}'),('${OUT}'); INSERT INTO pro_providers VALUES('${PROVIDER}','${PRO}'); INSERT INTO project_requests VALUES('${REQUEST}','${ANA}'); INSERT INTO pro_request_matches VALUES('${MATCH}','${REQUEST}','${PROVIDER}');
INSERT INTO ecard_threads VALUES('${THREAD}','${DIGITAL}','${PRO}','${ANA}'); INSERT INTO pro_cards VALUES('${CARD}','${PRO}','Roof Co','Fast','About us',null,true); INSERT INTO digital_cards VALUES('${DIGITAL}','${PRO}','Pro Person','pro',true,true); INSERT INTO event_reviews VALUES('${REVIEW}','${PRO}','live','note');
INSERT INTO pro_messages(match_id,sender_id,sender_type,content) VALUES('${MATCH}','${ANA}','customer','Hello'),('${MATCH}','${PRO}','pro','Something rude'); INSERT INTO ecard_messages(thread_id,sender_id,content) VALUES('${THREAD}','${ANA}','Hi there');`;

async function ready(before) {
  const db = new PGlite(); await db.exec(GROUND);
  await db.exec("CREATE TABLE story_reports(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), story_id uuid, reporter_user_id uuid, reason text, created_at timestamptz DEFAULT now()); CREATE TABLE atlas_universes(id uuid, status text); CREATE TABLE universe_visits(id uuid, user_id uuid);");
  await db.exec(sql('202609220003_ugc_reporting_blocking.sql')); await db.exec(sql('202609220004_ugc_surface_coverage.sql'));
  // Production also knows pro_review, added outside this repository.
  await db.exec("ALTER TABLE community_reports DROP CONSTRAINT community_reports_content_kind_check; ALTER TABLE community_reports ADD CONSTRAINT community_reports_content_kind_check CHECK(content_kind IN('universe_review','event_review','civic_question','cruise_visit','place_photo','ecard_endorsement','ecard','pro_review'));");
  if (before) await before(db);
  const mine = sql('202701010001_chat_and_card_reports.sql'); await db.exec(mine); await db.exec(mine); // twice on purpose
  await db.exec(ROWS);
  const as = async (uid, text, values = [], role = 'authenticated') => { await db.exec(`SELECT set_config('test.uid','${uid}',false),set_config('test.role','${role}',false); SET ROLE ${role}`); try { return (await db.query(text, values)).rows; } finally { await db.exec('RESET ROLE'); } };
  return { db, as, report: (uid, kind, what, why = 'harassment') => as(uid, 'SELECT report_content_v1($1,$2,$3) r', [kind, what, why]), block: (uid, kind, what) => as(uid, 'SELECT block_content_author_v1($1,$2) r', [kind, what]), queue: async () => (await as(OUT, 'SELECT admin_get_community_reports_v1() r', [], 'service_role'))[0].r };
}
const opt = { skip: PGlite ? false : 'PGlite is not installed here' };

test('a chat report reaches the staff list with the last messages', opt, async () => {
  const t = await ready(); await t.report(ANA, 'pro_chat', MATCH); await t.report(ANA, 'pro_chat', MATCH); await t.report(PRO, 'ecard_chat', THREAD); await t.report(ANA, 'pro_card', CARD);
  const { total, reports } = await t.queue(); assert.equal(total, 3, 'the same report twice stays one');
  const chat = reports.find(r => r.content_kind === 'pro_chat'); assert.equal(chat.text, 'Customer: Hello\nPro: Something rude'); assert.match(chat.context, /Reported by the customer/); assert.equal(chat.exists, true);
  const card = reports.find(r => r.content_kind === 'ecard_chat'); assert.equal(card.text, 'Visitor: Hi there'); assert.match(card.context, /Reported by the card owner/);
  assert.match(reports.find(r => r.content_kind === 'pro_card').text, /Roof Co/);
});
test('somebody outside the chat cannot report, block or learn anything', opt, async () => {
  const t = await ready(); for (const [kind, what] of [['pro_chat', MATCH], ['ecard_chat', THREAD]]) { await assert.rejects(t.report(OUT, kind, what), /SAFETY_CONTENT_UNAVAILABLE/); await assert.rejects(t.block(OUT, kind, what), /SAFETY_CONTENT_UNAVAILABLE/); }
  await assert.rejects(t.report('', 'pro_chat', MATCH), /SAFETY_AUTH_REQUIRED/);
  const [{ r }] = await t.as(OUT, 'SELECT admin_safety_content_snapshot($1,$2) r', ['pro_chat', MATCH], 'service_role'); assert.deepEqual(r, { exists: false }, 'staff cannot read a chat nobody reported');
  await assert.rejects(t.as(ANA, 'SELECT admin_safety_content_snapshot($1,$2)', ['pro_chat', MATCH]), /permission denied/); await assert.rejects(t.as(ANA, 'SELECT * FROM community_reports'), /permission denied/);
});
test('blocking closes the chat in both directions, also for the website', opt, async () => {
  const t = await ready(); await t.block(ANA, 'pro_chat', MATCH);
  assert.deepEqual((await t.db.query('SELECT blocker_id,blocked_id FROM blocked_users')).rows, [{ blocker_id: ANA, blocked_id: PRO }]);
  await assert.rejects(t.db.query(`INSERT INTO pro_messages(match_id,sender_id,sender_type,content) VALUES('${MATCH}','${PRO}','pro','again')`), /CHAT_CLOSED/);
  await assert.rejects(t.db.query(`INSERT INTO ecard_messages(thread_id,sender_id,content) VALUES('${THREAD}','${PRO}','again')`), /CHAT_CLOSED/);
  await assert.rejects(t.db.query(`INSERT INTO ecard_threads VALUES('${id(50)}','${DIGITAL}','${PRO}','${ANA}')`), /CHAT_CLOSED/);
  assert.equal((await t.as(ANA, 'SELECT id FROM pro_cards')).length, 0); assert.equal((await t.as(OUT, 'SELECT id FROM pro_cards')).length, 1);
});
test('staff can close and reopen a chat, and hide a card', opt, async () => {
  const t = await ready(); await t.report(ANA, 'pro_chat', MATCH); await t.report(ANA, 'pro_card', CARD); const { reports } = await t.queue();
  const act = (kind, action) => t.as(OUT, 'SELECT admin_moderate_community_report_v1($1,$2,$3)', [reports.find(r => r.content_kind === kind).id, action, 'staff'], 'service_role'), send = () => t.db.query(`INSERT INTO pro_messages(match_id,sender_id,sender_type,content) VALUES('${MATCH}','${PRO}','pro','x')`);
  await send(); await act('pro_chat', 'hide'); await assert.rejects(send(), /CHAT_CLOSED/); await act('pro_chat', 'restore'); await send();
  await act('pro_card', 'hide'); assert.equal((await t.as(OUT, 'SELECT id FROM pro_cards')).length, 0); assert.equal((await t.as(PRO, 'SELECT id FROM pro_cards')).length, 1, 'the owner still sees it');
});
test('older kinds work as before and no known kind is lost', opt, async () => {
  const t = await ready(); await t.report(ANA, 'event_review', REVIEW); await t.report(ANA, 'ecard', DIGITAL); const { reports } = await t.queue();
  assert.equal(reports.find(r => r.content_kind === 'event_review').text, 'note'); assert.equal(reports.find(r => r.content_kind === 'ecard').publicPath, '/pro');
  await t.db.query(`INSERT INTO community_reports(content_kind,content_id,reporter_id,reason) VALUES('pro_review','${id(60)}','${ANA}','spam')`);
  await assert.rejects(t.report(ANA, 'nonsense', REVIEW), /SAFETY_CONTENT_UNAVAILABLE/);
});
test('the check before says go on a fresh database and stop on a changed one', opt, async () => {
  const check = fs.readFileSync(path.join(root, 'supabase/manual/202701010001_2_check_before.sql'), 'utf8'), bad = async db => (await db.exec(check)).flatMap(part => part.rows || []).filter(row => row.result !== 'ok').map(row => row.what);
  let first; const t = await ready(async db => { await db.exec('CREATE TABLE account_deletion_policy(id boolean); CREATE FUNCTION delete_own_account_data() RETURNS jsonb LANGUAGE sql AS $$SELECT null::jsonb$$'); first = await bad(db); });
  assert.deepEqual(first, []); assert.deepEqual(await bad(t.db), ['not applied before: admin_safety_content_snapshot_public(text,uuid)', 'not applied before: resolve_safety_content_public(text,uuid)']);
});
test('taking it back restores the old behaviour and keeps the reports', opt, async () => {
  const t = await ready(), undo = fs.readFileSync(path.join(root, 'supabase/manual/202701010001_undo.sql'), 'utf8'); await t.report(ANA, 'pro_chat', MATCH); await t.block(ANA, 'pro_chat', MATCH); await t.db.exec(undo); await t.db.exec(undo);
  await t.db.query(`INSERT INTO pro_messages(match_id,sender_id,sender_type,content) VALUES('${MATCH}','${PRO}','pro','works')`); await t.report(ANA, 'event_review', REVIEW); await assert.rejects(t.report(ANA, 'pro_chat', MATCH), /SAFETY_CONTENT_UNAVAILABLE/);
  assert.equal((await t.db.query("SELECT 1 FROM community_reports WHERE content_kind='pro_chat'")).rows.length, 1); assert.equal((await t.as(ANA, 'SELECT id FROM pro_cards')).length, 1);
  await t.db.exec(sql('202701010001_chat_and_card_reports.sql')); await t.report(OUT, 'pro_card', CARD);
});
