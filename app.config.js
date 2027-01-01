/** app.json plus the one thing that depends on the computer building it: Firebase's file for Android push, kept out of this public repository. */
module.exports = ({ config }) => {
  const firebase = process.env.GOOGLE_SERVICES_JSON;
  return firebase ? { ...config, android: { ...config.android, googleServicesFile: firebase } } : config;
};
