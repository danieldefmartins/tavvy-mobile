/** Faults an outside review found before the first private Android test (January 1, 2027). */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript');
const root = path.resolve(__dirname, '../..'), read = file => fs.readFileSync(path.join(root, file), 'utf8'), locales = fs.readdirSync(path.join(root, 'i18n/locales'));
const load = (file, deps = {}) => { const exp = {}; new Function('require', 'exports', 'React', ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText)(name => { assert(name in deps, `${file} needs ${name}`); return deps[name]; }, exp, deps.react); return exp; };
const tick = async (times = 12) => { for (let i = 0; i < times; i++) await new Promise(resolve => setImmediate(resolve)); };

/** Runs one screen: state, refs and effects work, parts of the page are plain objects. */
function mount(file, deps, props) {
  const slots = []; let at = 0, again = false, page, effects = [];
  const slot = make => { const i = at++; if (!(i in slots)) slots[i] = make(); return slots[i]; };
  const React = {
    createElement: (type, p, ...children) => ({ type, props: { ...p, children: children.flat(9).filter(child => child || child === 0) } }), Fragment: 'Fragment',
    useState: first => { const s = slot(() => ({ value: typeof first === 'function' ? first() : first })); return [s.value, next => { s.value = typeof next === 'function' ? next(s.value) : next; again = true; }]; },
    useRef: first => slot(() => ({ current: first })),
    useEffect: (run, on) => { const s = slot(() => ({})); if (!s.on || on.some((value, i) => value !== s.on[i])) { s.on = on; effects.push(() => { s.stop?.(); s.stop = run(); }); } },
  };
  React.default = React; React.__esModule = true;
  const Screen = load(file, { ...deps, react: React }).default;
  const draw = () => { do { again = false; at = 0; page = Screen(props); const now = effects; effects = []; now.forEach(run => run()); } while (again); return page; };
  const all = (node = draw()) => node?.props ? [node, ...node.props.children.flatMap(child => all(child))] : Array.isArray(node) ? node.flatMap(all) : [];
  return { all: () => all(), texts: () => all().flatMap(node => [node.props.text, node.props.placeholder, ...node.props.children.filter(child => typeof child === 'string')]).filter(Boolean), press: async text => { const found = all().find(node => node.props.text === text && node.props.onPress); assert(found, 'no button ' + text); await found.props.onPress(); await tick(); }, field: value => all().find(node => node.props.onChangeText).props.onChangeText(value), stop: () => slots.forEach(s => s.stop?.()) };
}
const parts = Object.fromEntries(['Chip', 'Chips', 'Field', 'Hint', 'Main', 'Note', 'Quiet', 'Row', 'StepScreen', 'Title'].map(name => [name, name]));
const shared = { 'react-native': { Image: 'Image', Text: 'Text', TouchableOpacity: 'TouchableOpacity', View: 'View', TextInput: 'TextInput', ActivityIndicator: 'ActivityIndicator', StyleSheet: { create: s => s, absoluteFillObject: {} } }, '@expo/vector-icons': { Ionicons: 'Ionicons' }, '../components/steps/StepScreen': { ...parts, useStepColors: () => ({}) }, '../hooks/useReleaseCopy': { useReleaseCopy: () => text => text } };

test('every button leads to a page that exists where the button is', () => {
  const app = read('App.tsx'), stacks = {}, tabs = new Set([...app.matchAll(/<Tab\.Screen name="(\w+)"/g)].map(m => m[1])), pages = {}, files = {};
  for (const m of app.matchAll(/<(\w+StackNav)\.Screen\s+name="(\w+)"/g)) (stacks[m[1]] ??= new Set()).add(m[2]);
  for (const m of app.matchAll(/StackNav\.Screen\s+name="(\w+)"(?:\s+component=\{(\w+)|>\{props => <(\w+))/g)) pages[m[1]] = m[2] || m[3];
  for (const m of app.matchAll(/import (\w+)(?:,[^}]*})? from '(\.[^']+)'/g)) files[m[1]] = m[2];
  const find = (from, name) => ['.tsx', '.ts', '/index.tsx', '/index.ts', ''].map(end => path.join(path.dirname(from), name) + end).find(file => fs.existsSync(path.join(root, file)) && fs.statSync(path.join(root, file)).isFile());
  const reach = (file, seen = new Set()) => { if (!file || seen.has(file) || !/^(components|screens)/.test(file)) return seen; seen.add(file); for (const m of read(file).matchAll(/from '(\.[^']+)'/g)) reach(find(file, m[1]), seen); return seen; };
  const dead = new Set(); let checked = 0;
  for (const [stack, names] of Object.entries(stacks)) { if (stack === 'AtlasStackNav') continue; // not on any tab
    for (const name of names) for (const file of reach(files[pages[name]] && find('App.tsx', files[pages[name]]))) for (const m of read(file).matchAll(/navigation[^\n;]{0,20}\.(?:navigate|replace|push)\('([A-Z]\w+)'/g)) { checked++; if (!names.has(m[1]) && !tabs.has(m[1])) dead.add(`${stack} ${name} -> ${m[1]}`); } }
  assert(checked > 100);
  // Sign-in goes there only when it was opened from the restaurant claim, which the Pros pages do not have.
  assert.deepEqual([...dead].filter(line => !/^ProsStackNav (Login|SignUp) -> ClaimBusiness$/.test(line)), []);
  for (const stack of ['HomeStackNav', 'MenuStackNav', 'UniverseStackNav']) for (const name of ['AddPhoto', 'PlacePhotos', 'AddReview']) assert(stacks[stack].has(name), `${stack} ${name}`);
});

function photoPage(permission, gallery) {
  const calls = [], alerts = [];
  const page = mount('screens/AddPhotoScreen.tsx', { ...shared, 'react-native': { ...shared['react-native'], Alert: { alert: (...all) => alerts.push(all) }, AppState: { addEventListener: () => ({ remove() {} }) }, Linking: { openSettings: async () => { calls.push('settings'); } } }, '../components/KeyboardSpace': { KeyboardAvoidingView: 'Keyboard' }, 'expo-camera': { CameraView: 'CameraView', useCameraPermissions: () => [permission, async () => { calls.push('ask'); }, async () => {}] }, 'expo-image-picker': { launchImageLibraryAsync: async () => { calls.push('gallery'); if (!gallery) throw new Error('refused'); return gallery; } }, '../lib/placePhotoUpload': {}, '../contexts/AuthContext': { useAuth: () => ({ user: { id: 'u' } }) } }, { route: { params: { placeId: 'p', placeName: 'Cafe' } }, navigation: { goBack() {} } });
  return { page, calls, alerts };
}
test('without the camera a picture can still be chosen and is shown', async () => {
  const { page, calls } = photoPage({ granted: false, canAskAgain: false }, { canceled: false, assets: [{ uri: 'file:///one.jpg' }] });
  assert(!page.texts().includes('Take a photo')); await page.press('Open Settings'); await page.press('Choose from your photos');
  assert.deepEqual(calls, ['settings', 'gallery']); assert(page.all().some(node => node.type === 'Image' && node.props.source.uri === 'file:///one.jpg')); assert(page.texts().includes('Use photo'));
});
test('before the first answer the camera question is still offered, and a closed gallery says why', async () => {
  const { page, calls, alerts } = photoPage({ granted: false, canAskAgain: true }); await page.press('Take a photo'); await page.press('Choose from your photos'); assert.deepEqual(calls, ['ask', 'gallery']); assert.match(alerts[0][0], /could not open/);
});

const row = (id, category) => ({ id, category, title: id, start_time: new Date().toISOString(), city: 'x' }), towns = { Boston: { latitude: 42, longitude: -71, city: 'Boston', label: 'Boston' }, Miami: { latitude: 25, longitude: -80, city: 'Miami', label: 'Miami' } };
function eventsPage({ granted, current, last = null, saved = null, events }) {
  const stored = [];
  return { stored, page: mount('screens/HappeningNowScreen.tsx', { ...shared, '@react-native-async-storage/async-storage': { __esModule: true, default: { getItem: async () => saved && JSON.stringify(saved), setItem: async (_, value) => { stored.push(JSON.parse(value)); } } }, 'expo-location': { getForegroundPermissionsAsync: async () => ({ status: granted ? 'granted' : 'denied' }), requestForegroundPermissionsAsync: async () => ({ status: granted ? 'granted' : 'denied' }), getLastKnownPositionAsync: async () => last, getCurrentPositionAsync: () => current }, '@react-navigation/native': { useNavigation: () => ({}) }, 'react-i18next': { useTranslation: () => ({ i18n: { language: 'en' } }) }, '../lib/eventDiscovery': { eventPrice: () => '' }, '../lib/eventsService': { getHappeningNowEvents: async ({ lat }) => events(lat) }, '../lib/geoSearch': { searchArea: async text => [towns[text]] } }, {}) };
}
const settle = async page => { for (let i = 0; i < 3; i++) { page.all(); await tick(); } };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
test('a new town starts without the old category, so its events show', async () => {
  const { page } = eventsPage({ saved: { lat: 42, lng: -71, name: 'Boston' }, events: lat => lat === 42 ? [row('Jazz', 'concerts'), row('Game', 'sports')] : [row('Opera', 'concerts'), row('Fair', 'festivals')] });
  await settle(page); await page.press('Concerts'); assert(page.texts().includes('Jazz')); assert(!page.texts().includes('Game'));
  const town = page.all().find(node => node.type === 'TouchableOpacity' && node.props.children.some(child => child.props?.children[0] === 'Boston')); town.props.onPress(); page.field('Miami'); page.all(); await wait(350); await tick(); await page.press('Miami');
  await settle(page); assert(page.texts().includes('Opera')); assert(page.texts().includes('Fair')); page.stop();
});
test('the town question is there while the phone looks for its position, and a late position does not replace the town', async () => {
  let answer; const { page, stored } = eventsPage({ granted: true, current: new Promise(resolve => { answer = resolve; }), events: () => [row('Opera', 'concerts')] });
  page.all(); await tick(); assert(page.texts().includes('Town or ZIP code')); page.field('Miami'); page.all(); await wait(350); await tick(); await page.press('Miami'); page.all(); await tick(); assert(page.texts().includes('Opera'));
  answer({ coords: { latitude: 1, longitude: 1 } }); await tick(); assert.deepEqual(stored.map(area => area.name), ['Miami']); page.stop();
});
test('a position that never comes stops after ten seconds and the button works again', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const { page } = eventsPage({ granted: true, current: new Promise(() => {}), events: () => [] });
  page.all(); await tick(); assert(page.texts().includes('Loading…')); t.mock.timers.tick(10000); await tick(); assert(page.texts().includes('Use my location'));
  const pressed = page.press('Use my location'); await tick(); t.mock.timers.tick(10000); await pressed; assert(page.texts().some(text => /Type a town instead/.test(text))); page.stop();
});

test('shared place links are understood, everything else is left alone', () => {
  const share = load('lib/placeShare.ts'), links = load('lib/placeLinks.ts', { react: {}, 'react-native': {}, './placeShare': share }).placeIdFromLink, uuid = '77000300-0000-4000-8000-000000000011';
  for (const id of [uuid, 'fsq:4b0588f1f964a52044a222e3']) { assert.equal(links(share.placeShareUrl(id)), id); assert.equal(links(`tavvy://place/${encodeURIComponent(id)}?from=x`), id); assert.equal(links(`https://tavvy.com/app/place/${id}/reviews`), id); }
  for (const url of [null, 'https://tavvy.com/app', 'https://tavvy.com/app/place/', 'https://tavvy.com.evil.example/app/place/' + uuid, 'http://tavvy.com/app/place/' + uuid, 'tavvy://auth/callback?code=1', 'tavvy://place/%E0%A4%A', 'tavvy://place/..%2Fx', 'https://tavvy.com/maria']) assert.equal(links(url), null, String(url));
});
test('a link that starts the app waits for the pages, a later one opens at once, with home underneath', async () => {
  const went = []; let ready = false, hear; const id = '77000300-0000-4000-8000-000000000011';
  const { usePlaceLinks } = load('lib/placeLinks.ts', { react: { useRef: current => ({ current }), useEffect: run => run() }, 'react-native': { Linking: { addEventListener: (_, listener) => { hear = listener; return { remove() {} }; }, getInitialURL: async () => 'https://tavvy.com/app/place/' + id } }, './placeShare': load('lib/placeShare.ts') });
  const open = usePlaceLinks({ isReady: () => ready, navigate: (...all) => went.push(all) }); await tick(); assert.equal(went.length, 0); ready = true; open(); open(); assert.deepEqual(went, [['Home', { screen: 'PlaceDetails', params: { placeId: id }, initial: false }]]); hear({ url: 'tavvy://auth/callback' }); hear({ url: 'tavvy://place/' + id }); assert.equal(went.length, 2);
});
test('Android asks only for place pages of tavvy.com', () => {
  assert.deepEqual(JSON.parse(read('app.json')).expo.android.intentFilters, [{ action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: 'tavvy.com', pathPrefix: '/app/place/' }], category: ['BROWSABLE', 'DEFAULT'] }]);
});

test('offline warning and photo pages have no fixed English and every phrase exists in 17 languages', () => {
  const { RELEASE_COPY_KEYS, EXISTING_COPY_KEYS } = load('lib/releaseCopy.ts'), lower = Object.fromEntries(Object.entries(RELEASE_COPY_KEYS).map(([text, key]) => [text.toLowerCase(), key])), phrases = new Set(['Photos could not be loaded.', 'Open Settings']); assert.equal(locales.length, 17);
  for (const file of ['contexts/NetworkContext.tsx', 'screens/AddPhotoScreen.tsx', 'screens/PlacePhotosScreen.tsx']) { const source = read(file);
    for (const m of source.matchAll(/copy\((?:\w+[^')]*\? )?'([^']+)'(?: : '([^']+)')?\)/g)) for (const text of m.slice(1)) if (text) phrases.add(text);
    assert.doesNotMatch(source, />\s*[A-Z][a-z]+[^<>{}=;()]*<\/Text>|(?:placeholder|accessibilityLabel)="[A-Z]|Alert\.alert\('/, file); }
  assert(phrases.size > 20);
  for (const language of locales) { const words = JSON.parse(read(`i18n/locales/${language}/translation.json`)); for (const text of phrases) { const key = lower[text.toLowerCase()], found = key ? words.release[key] : (EXISTING_COPY_KEYS[text.toLowerCase()] || '').split('.').reduce((at, part) => at?.[part], words); assert(found, `${language}: ${text}`); } }
});
test('the offline warning does not cover the Back button or catch taps', () => {
  const source = read('contexts/NetworkContext.tsx'); assert.match(source, /<Animated\.View pointerEvents="none"/); assert.match(source, /\{ bottom: bottom \+ 68 \}/); assert.doesNotMatch(source, /\btop: \d/);
});
