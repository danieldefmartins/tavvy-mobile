const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const root = path.resolve(__dirname, '../..'), read = file => fs.readFileSync(path.join(root, file), 'utf8');
const load = (file, deps = {}) => { const exp = {}; new Function('require', 'exports', ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(name => deps[name], exp); return exp; };
const safety = load('lib/contentSafety.ts', { './supabaseClient': { supabase: {} } }), { RELEASE_COPY_KEYS, EXISTING_COPY_KEYS } = load('lib/releaseCopy.ts'), id = '77000300-0000-4000-8000-000000000011';

test('chats and both kinds of cards can be reported, under the names the server knows', async () => {
  const sql = read('supabase/migrations/202701010001_chat_and_card_reports.sql');
  for (const kind of ['pro_chat', 'ecard_chat', 'pro_card']) { let sent; assert.equal(await safety.reportContent(kind, id, 'harassment', { rpc: async (name, args) => { sent = [name, args]; return { data: { submitted: true, reportId: id }, error: null }; } }), id); assert.deepEqual(sent, ['report_content_v1', { p_kind: kind, p_content_id: id, p_reason: 'harassment' }]); assert(sql.includes(`p_kind='${kind}'`)); }
});
test('reasons fit what is reported', () => {
  for (const kind of ['pro_chat', 'ecard_chat', 'pro_card', 'ecard']) assert(!safety.reasonsFor(kind).some(reason => ['wrong_place', 'conflict_of_interest'].includes(reason)), kind);
  assert.equal(safety.reasonsFor('pro_chat')[0], 'harassment'); assert.equal(safety.reasonsFor('place_review').length, 9);
});
test('the button is in the pro chat, the card chat and the Wallet', () => {
  assert.match(read('screens/ProsMessagesScreen.tsx'), /kind="pro_chat"/); assert.match(read('components/ecard/CardMessages.tsx'), /kind="ecard_chat"/); assert.match(read('screens/WalletScreen.tsx'), /kind="pro_card"/);
});
test('every phrase in the report window is translated in all 17 languages', () => {
  const lower = Object.fromEntries(Object.entries(RELEASE_COPY_KEYS).map(([text, key]) => [text.toLowerCase(), key])), source = read('components/ContentSafetyActions.tsx');
  const phrases = [...source.matchAll(/'([A-Z][a-z]+[^'<]*)'/g)].map(match => match[1]).filter(text => !['Login'].includes(text));
  assert(phrases.length > 25);
  for (const language of fs.readdirSync(path.join(root, 'i18n/locales'))) { const words = JSON.parse(read(`i18n/locales/${language}/translation.json`)); for (const text of phrases) { const key = lower[text.toLowerCase()]; const found = key ? words.release[key] : (EXISTING_COPY_KEYS[text.toLowerCase()] || '').split('.').reduce((at, part) => at?.[part], words); assert(found, `${language}: ${text}`); } }
});
