/**
 * app.json plus what depends on the computer building it:
 *  - GOOGLE_SERVICES_JSON: Firebase's file for Android push, kept out of this public repository.
 *  - TAVVY_ANDROID_ID: tries another Android app ID without changing the project.
 * The Android app ID itself lives in ONE place, `android.package` in app.json. It can never change after
 * the first upload to Google Play. Nothing else in the project may spell it out (android-play.test.cjs checks).
 */
module.exports = ({ config }) => {
  const firebase = process.env.GOOGLE_SERVICES_JSON, id = process.env.TAVVY_ANDROID_ID;
  if (id && !/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(id)) throw new Error(`Not an Android app ID: ${id}`);
  if (!firebase && !id) return config;
  return { ...config, android: { ...config.android, ...(id && { package: id }), ...(firebase && { googleServicesFile: firebase }) } };
};
