/**
 * Android settings Expo 53 has no switch for:
 *  - Android 16 (target 36) turns the new back gesture on by default and then stops
 *    calling React Native's back handler, so the old behavior is kept on purpose.
 *  - the list of languages for the phone's own "App language" page.
 *  - release signing. The key and its passwords never live in the project: they are
 *    read from TAVVY_UPLOAD_STORE_FILE, _STORE_PASSWORD, _KEY_ALIAS and _KEY_PASSWORD.
 */
const { withAndroidManifest, withAppBuildGradle, withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const LANGUAGES = ['en', 'es', 'pt', 'fr', 'de', 'it', 'nl', 'ru', 'ar', 'tr', 'hi', 'id', 'th', 'vi', 'ja', 'ko', 'zh'];
const SIGNING = `
        release {
            def uploadKey = System.getenv("TAVVY_UPLOAD_STORE_FILE")
            if (uploadKey) {
                storeFile file(uploadKey)
                storePassword System.getenv("TAVVY_UPLOAD_STORE_PASSWORD")
                keyAlias System.getenv("TAVVY_UPLOAD_KEY_ALIAS")
                keyPassword System.getenv("TAVVY_UPLOAD_KEY_PASSWORD")
            }
        }`;

module.exports = function withAndroidPlay(config) {
  config = withAndroidManifest(config, mod => {
    const manifest = mod.modResults.manifest, app = manifest.application[0].$;
    app['android:enableOnBackInvokedCallback'] = 'false';
    app['android:localeConfig'] = '@xml/locales_config';
    // Folding, unfolding or resizing the window must not restart the app and lose what was typed.
    const main = manifest.application[0].activity.find(item => item.$['android:name'] === '.MainActivity').$;
    main['android:configChanges'] = [...new Set([...main['android:configChanges'].split('|'), 'smallestScreenSize', 'density'])].join('|');
    // Only Android 9 and older need storage access, to take a picture.
    for (const item of manifest['uses-permission'] || []) if (item.$['android:name'] === 'android.permission.WRITE_EXTERNAL_STORAGE') item.$['android:maxSdkVersion'] = '28';
    return mod;
  });
  config = withDangerousMod(config, ['android', mod => {
    const folder = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'locales_config.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<locale-config xmlns:android="http://schemas.android.com/apk/res/android">\n${LANGUAGES.map(code => `    <locale android:name="${code}"/>`).join('\n')}\n</locale-config>\n`);
    return mod;
  }]);
  return withAppBuildGradle(config, mod => {
    let gradle = mod.modResults.contents;
    if (!gradle.includes('TAVVY_UPLOAD_STORE_FILE')) {
      gradle = gradle.replace(/signingConfigs \{/, match => match + SIGNING);
      gradle = gradle.replace(/(buildTypes \{[\s\S]*?release \{[\s\S]*?)signingConfig signingConfigs\.debug/, '$1signingConfig System.getenv("TAVVY_UPLOAD_STORE_FILE") ? signingConfigs.release : signingConfigs.debug');
    }
    mod.modResults.contents = gradle;
    return mod;
  });
};
