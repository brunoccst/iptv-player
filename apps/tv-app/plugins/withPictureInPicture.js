// @ts-check
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/**
 * Lets the main activity go into a picture-in-picture window (phones, DECISIONS.md#d-256). `smallestScreenSize` keeps
 * Android from restarting the activity when the window shrinks.
 * @type {import('expo/config-plugins').ConfigPlugin}
 */
const withPictureInPicture = (config) =>
  withAndroidManifest(config, (manifest) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest.modResults);
    const changes = (activity.$['android:configChanges'] ?? '').split('|').filter(Boolean);
    for (const change of ['screenSize', 'smallestScreenSize', 'screenLayout', 'orientation']) {
      if (!changes.includes(change)) changes.push(change);
    }
    activity.$['android:configChanges'] = changes.join('|');
    activity.$['android:supportsPictureInPicture'] = 'true';
    return manifest;
  });

module.exports = withPictureInPicture;
