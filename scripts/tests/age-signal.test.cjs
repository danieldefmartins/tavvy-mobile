// The age question: only where a law asks, only on a calm screen, once. A pretend phone answers and time runs 20 times faster.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const root = path.resolve(__dirname, '../..'), read = file => fs.readFileSync(path.join(root, file), 'utf8'), real = ms => new Promise(done => setTimeout(done, ms / 20));
const lib = {}; new Function('exports', ts.transpileModule(read('lib/ageSignal.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(lib);

function phone(words, { memory = new Map(), none = false, storage = true } = {}) {
  const p = { say: w => { words = w; }, calls: [], memory, calm: true, held: null }, has = w => words.split(' ').includes(w);
  const native = {
    check: async () => { p.calls.push('check'); if (has('broken')) throw Error('x'); if (has('hang')) return new Promise(() => {}); return { result: has('yes') ? 'yes' : has('no') ? 'no' : 'error' }; },
    ask: () => { p.calls.push('ask'); const g = ['under13', '13-15', '16-17', 'adult'].find(has), a = g ? { result: 'shared', group: g } : { result: has('refuse') ? 'refused' : has('later') ? 'later' : 'error', group: 'unknown' }; return has('slow') ? new Promise(yes => { p.answer = yes; p.held = () => yes(a); }) : Promise.resolve(a); },
    stop: async () => { p.calls.push('stop'); p.held = null; p.answer?.({ result: 'later', group: 'unknown' }); },
  };
  const note = storage ? { getItem: async k => memory.get(k) ?? null, setItem: async (k, v) => { memory.set(k, v); } } : { getItem: async () => { throw Error('full'); }, setItem: async () => { throw Error('full'); } };
  p.age = lib.createAgeSignal(none ? null : native, note, real); p.start = again => p.age.start(() => p.calm, again); p.note = () => JSON.stringify([...memory]); p.count = m => p.calls.filter(c => c === m).length;
  return p;
}
test('no phone part, not required, or an error: nothing happens and nothing is noted', async () => {
  let p = phone('yes adult', { none: true }); assert.equal(await p.start(), 'unknown'); assert.equal(await p.age.under13(() => true), false); assert.equal(p.note(), '[]');
  p = phone('no'); const run = p.start(); await real(500); assert.deepEqual(p.calls, [], 'the first screen comes first'); await run; assert.deepEqual(p.calls, ['check']); assert.equal(p.note(), '[]');
  for (const words of ['error', 'broken', 'yes fail']) { p = phone(words); await p.start(); assert.equal(p.age.group(), 'unknown'); assert.equal(p.note(), '[]', words); }
});
test('asked once; the note holds no age; asked again only when an account is made', async () => {
  for (const group of ['under13', '13-15', '16-17', 'adult']) {
    const p = phone('yes ' + group); await p.start(); assert.equal(p.age.group(), group); assert.equal(p.note(), '[["agesignal.asked","1"]]');
    const next = phone('yes ' + group, { memory: p.memory }); await next.start(); assert.deepEqual(next.calls, []); assert.equal(next.age.group(), 'unknown');
    assert.equal(await next.age.under13(() => true), group === 'under13'); assert.equal(next.count('ask'), 1);
  }
  const p = phone('yes refuse'); await p.start(); assert.equal(await p.age.under13(() => true), false); assert.equal(p.count('ask'), 1, 'a refusal is not asked twice in one start');
  const full = phone('yes adult', { storage: false }); await full.start(); assert.equal(full.age.group(), 'adult');
});
test('it waits for the calm screen and takes the question back when the person goes on', async () => {
  let p = phone('yes adult'); p.calm = false; let run = p.start(); await real(4000); assert.deepEqual(p.calls, ['check']); p.calm = true; await run; assert.equal(p.age.group(), 'adult');
  p = phone('yes slow 13-15'); run = p.start(); await real(1800); assert.equal(p.count('ask'), 1); p.calm = false; await real(900); assert.deepEqual(p.calls, ['check', 'ask', 'stop']); assert.equal(p.note(), '[]');
  p.calm = true; await real(3500); assert.equal(p.count('ask'), 2); p.held(); await run; assert.equal(p.age.group(), '13-15');
  p = phone('yes later'); run = p.start(); await real(7000); assert(p.count('ask') >= 2); p.say('yes adult'); await run; assert.equal(p.age.group(), 'adult');
});
test('making an account: also while the home page still waits, and never held up by a slow phone', async () => {
  const p = phone('yes under13'); p.calm = false; void p.start(); await real(1500); assert.equal(await p.age.under13(() => true), true);
  const slow = phone('hang'), from = Date.now(); assert.equal(await slow.age.under13(() => true), false); assert(Date.now() - from < 2000);
});
test('both ways to make an account ask first, and no pretend answer can reach a store build', () => {
  const auth = read('components/auth/AuthScreen.tsx'); assert.equal(auth.match(/await isTooYoungForAccount\(\)/g).length, 2); assert(auth.indexOf('await isTooYoungForAccount()) { setProblem(TOO_YOUNG); return; }\n') < auth.indexOf('await signUp('));
  assert.match(read('App.tsx'), /startAgeSignal\(\(\) => navigationRef\.getCurrentRoute\(\)\?\.name === 'HomeMain'\)/);
  const android = 'modules/age-signal/android/src/'; for (const part of ['main', 'release']) for (const file of fs.readdirSync(path.join(root, android, part), { recursive: true })) if (/\.(java|kt)$/.test(file)) assert(!/AGE_PRETEND|age_pretend/.test(read(android + part + '/' + file)), file);
  assert.match(read('modules/age-signal/ios/AgePretend.swift'), /^(\/\/.*\n)*#if AGE_PRETEND \|\| DEBUG/);
  assert.match(read('ios/Tavvy/Tavvy.entitlements'), /declared-age-range/); assert.equal(JSON.parse(read('app.json')).expo.ios.entitlements['com.apple.developer.declared-age-range'], true);
});
