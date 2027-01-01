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
