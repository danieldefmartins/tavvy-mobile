/** What Google Play would refuse, kept from coming back. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '../..'), read = file => fs.readFileSync(path.join(root, file), 'utf8');
const app = JSON.parse(read('app.json')).expo;

test('Android targets version 36 and asks for no contacts, overlay or storage reading', () => {
  const build = app.plugins.find(item => Array.isArray(item) && item[0] === 'expo-build-properties')[1].android;
  assert.equal(build.targetSdkVersion, 36); assert.equal(build.compileSdkVersion, 36);
  for (const name of ['READ_CONTACTS', 'WRITE_CONTACTS', 'SYSTEM_ALERT_WINDOW', 'READ_EXTERNAL_STORAGE']) assert(app.android.blockedPermissions.includes('android.permission.' + name), name);
});
test('Android has no outside checkout: the only Stripe call sits behind the paid-plans switch', () => {
  assert.match(read('lib/iapConfig.ts'), /PAID_PLANS_VISIBLE: boolean = Platform\.OS !== 'android'/);
  const upsell = read('screens/ecard/ECardPremiumUpsellScreen.tsx');
  assert.match(upsell, /if \(isLoading \|\| !PAID_PLANS_VISIBLE\) return;/);
  assert.match(upsell, /if \(!PAID_PLANS_VISIBLE\) return <StepScreen/);
});
test('Stripe and the Apple purchase library stay out of the Android app', () => {
  const { dependencies } = require(path.join(root, 'react-native.config.js'));
  for (const name of ['react-native-iap', '@stripe/stripe-react-native']) assert.equal(dependencies[name].platforms.android, null);
});
test('the Android app ID is one setting', () => {
  const config = require(path.join(root, 'app.config.js')), before = { ...process.env }, current = app.android.package;
  const named = require('node:child_process').execFileSync('git', ['grep', '-lF', '-e', current, '--', '.', ':!*.md'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
  assert.deepEqual(named, ['app.json']);
  try {
    delete process.env.GOOGLE_SERVICES_JSON; delete process.env.TAVVY_ANDROID_ID; assert.equal(config({ config: app }).android.package, current);
    process.env.TAVVY_ANDROID_ID = 'com.example.trial'; const changed = config({ config: app }); assert.equal(changed.android.package, 'com.example.trial'); assert.equal(changed.android.versionCode, app.android.versionCode); assert.equal(changed.ios.bundleIdentifier, app.ios.bundleIdentifier);
    process.env.TAVVY_ANDROID_ID = 'not valid'; assert.throws(() => config({ config: app }), /Not an Android app ID/);
  } finally { process.env = before; }
});
