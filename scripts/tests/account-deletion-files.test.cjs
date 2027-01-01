// Deleting an account must also delete the files. Runs the real server code against a pretend storage; no network.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const root = path.resolve(__dirname, '../..'), ME = '11111111-1111-4111-8111-111111111111', OTHER = '22222222-2222-4222-8222-222222222222';
const BUCKETS = ['avatars', 'ecard-assets', 'place-photos', 'place-stories', 'verification-documents'];

function server({ files, approved = true, missing = [], broken = '' }) {
  const order = [];
  const bucket = name => ({
    list: async (folder, { limit, offset }) => {
      if (missing.includes(name)) return { data: null, error: { message: 'Bucket not found' } };
      if (broken === name) return { data: null, error: { message: 'timeout' } };
      const seen = new Map();
      for (const file of files[name] || []) if (file.startsWith(folder + '/')) { const [head, ...rest] = file.slice(folder.length + 1).split('/'); seen.set(head, { name: head, id: rest.length ? null : file }); }
      return { data: [...seen.values()].slice(offset, offset + limit), error: null };
    },
    remove: async paths => { order.push(`files:${name}`); files[name] = files[name].filter(file => !paths.includes(file)); return { data: [], error: null }; },
  });
  const admin = {
    from: table => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: table === 'account_deletion_policy' ? { approved } : null }) }; return q; },
    storage: { from: bucket }, auth: { admin: { deleteUser: async id => { order.push(`login:${id}`); return { error: null }; } } },
  };
  const caller = { auth: { getUser: async () => ({ data: { user: { id: ME } }, error: null }) }, rpc: async name => { order.push(`sql:${name}`); return { error: null }; } };
  const exp = {}, env = { SUPABASE_URL: 'x', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service' };
  const js = ts.transpileModule(fs.readFileSync(path.join(root, 'supabase/functions/delete-account/handler.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  new Function('require', 'exports', 'Deno', 'console', js)(name => name.includes('supabase-js') ? { createClient: (_url, key) => key === 'service' ? admin : caller } : { default: class {} }, exp, { env: { get: key => env[key] } }, { ...console, warn() {}, error() {} });
  return { order, run: () => exp.handleDeleteAccount({ headers: { get: () => 'Bearer test' } }) };
}
const everywhere = () => Object.fromEntries(BUCKETS.map(name => [name, [`${ME}/a.jpg`, `${ME}/place-1/b.mp4`, `${OTHER}/keep.jpg`]]));

test('files of every upload bucket go, stories and verification documents too; other people keep theirs', async () => {
  const files = everywhere(), { order, run } = server({ files });
  assert.deepEqual(await run(), { status: 'deleted' });
  for (const name of BUCKETS) assert.deepEqual(files[name], [`${OTHER}/keep.jpg`], name);
  assert.deepEqual(order.slice(0, 2), ['sql:delete_own_account_leftovers', 'sql:delete_own_account_data']); assert.equal(order.at(-1), `login:${ME}`, 'the login goes last');
});
test('more than one page of files is cleared', async () => {
  const files = { 'place-stories': Array.from({ length: 2300 }, (_, i) => `${ME}/place/${i}.mp4`) };
  assert.equal((await server({ files }).run()).status, 'deleted'); assert.deepEqual(files['place-stories'], []);
});
test('a storage problem stops before the login is deleted, so the person can try again', async () => {
  const { order, run } = server({ files: everywhere(), broken: 'verification-documents' });
  assert.equal((await run()).code, 'DELETION_FAILED'); assert(!order.some(step => step.startsWith('login')));
});
test('a bucket that was never created does not stop the deletion', async () => assert.equal((await server({ files: everywhere(), missing: ['verification-documents'] }).run()).status, 'deleted'));
test('nothing is touched while deletion is not approved', async () => { const { order, run } = server({ files: everywhere(), approved: false }); assert.equal((await run()).status, 'unavailable'); assert.deepEqual(order, []); });
test('every bucket the app uploads to is on the server list', () => {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []);
  const used = new Set(['lib', 'screens', 'components', 'hooks'].flatMap(dir => walk(path.join(root, dir))).flatMap(file => [...fs.readFileSync(file, 'utf8').matchAll(/storage\s*\.from\(['"]([a-z-]+)['"]\)/g)].map(m => m[1])));
  for (const name of used) assert(BUCKETS.includes(name), name);
  assert(used.size >= 4);
});

let PGlite; try { ({ PGlite } = require(process.env.PGLITE_MODULE || '@electric-sql/pglite')); } catch { /* skipped */ }
test('requests, chats, saved places and strikes are cleared; other people keep theirs', { skip: PGlite ? false : 'PGlite is not installed here' }, async () => {
  const db = new PGlite(), sql = fs.readFileSync(path.join(root, 'supabase/migrations/202701010002_account_deletion_leftovers.sql'), 'utf8');
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO authenticated; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('test.uid',true),'')::uuid$$;
    CREATE TABLE account_deletion_policy(id boolean, approved boolean); INSERT INTO account_deletion_policy VALUES(true,false);
    CREATE TABLE saved_places(user_id uuid); CREATE TABLE user_strikes(user_id uuid); CREATE TABLE pro_messages(sender_id uuid, content text); CREATE TABLE ecard_threads(id int, sender_id uuid, card_owner_id uuid); CREATE TABLE ecard_messages(thread_id int, sender_id uuid, content text);
    CREATE TABLE project_requests(id int, user_id uuid, customer_name text NOT NULL, customer_phone text, description text NOT NULL, dynamic_answers jsonb NOT NULL, photos text[] NOT NULL, city text); CREATE TABLE tavvy_places(id int, created_by uuid);
    INSERT INTO ecard_threads VALUES(1,'${ME}','${OTHER}'),(2,'${OTHER}','${OTHER}'); INSERT INTO ecard_messages VALUES(1,'${OTHER}','a'),(2,'${OTHER}','b');`);
  for (const who of [ME, OTHER]) await db.exec(`INSERT INTO saved_places VALUES('${who}'); INSERT INTO user_strikes VALUES('${who}'); INSERT INTO pro_messages VALUES('${who}','text'); INSERT INTO tavvy_places VALUES(1,'${who}'); INSERT INTO project_requests VALUES(1,'${who}','Ana','555','Roof','{"a":1}','{x.jpg}','Boston')`);
  await db.exec(sql); await db.exec(sql);
  const run = async uid => { await db.exec(`SELECT set_config('test.uid','${uid}',false); SET ROLE authenticated`); try { await db.query('SELECT delete_own_account_leftovers()'); } finally { await db.exec('RESET ROLE'); } }, rows = async q => (await db.query(q)).rows;
  await assert.rejects(run(ME), /NOT_APPROVED/); await db.exec('UPDATE account_deletion_policy SET approved=true'); await assert.rejects(run(''), /NO_CALLER/); await run(ME); await run(ME);
  for (const [table, column] of [['saved_places', 'user_id'], ['user_strikes', 'user_id'], ['pro_messages', 'sender_id']]) assert.deepEqual(await rows(`SELECT ${column} who FROM ${table}`), [{ who: OTHER }], table);
  assert.deepEqual(await rows('SELECT thread_id FROM ecard_messages'), [{ thread_id: 2 }]);
  assert.deepEqual(await rows('SELECT customer_name,customer_phone,description,dynamic_answers,photos FROM project_requests WHERE user_id IS NULL'), [{ customer_name: '', customer_phone: null, description: '', dynamic_answers: {}, photos: [] }]);
  assert.equal((await rows(`SELECT 1 FROM project_requests WHERE user_id='${OTHER}' AND customer_name='Ana'`)).length, 1); assert.equal((await rows('SELECT 1 FROM tavvy_places WHERE created_by IS NULL')).length, 1);
});
