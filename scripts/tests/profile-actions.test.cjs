const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = file => fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8'), screen = read('screens/ProfileScreen.tsx');
test('Profile rows open screens that exist', () => { const app = read('App.tsx'); for (const [, name] of screen.matchAll(/navigation\.navigate\('(\w+)'/g)) assert.ok(name === 'Home' || app.includes(`name="${name}"`), name); assert.match(screen, /'SavedMain'/); });
test('a failed count is an error on screen, never a zero', () => { assert.match(screen, /failed \? <><Note>/); assert.doesNotMatch(screen, /\|\| 0\}/); });
test('the installed version is shown in Settings', () => assert.match(read('screens/SettingsScreen.tsx'), /Constants\.expoConfig\?\.version/));
