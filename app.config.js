// Wraps app.json. Only used to embed the expo-updates channel in builds made
// outside EAS (GitHub Actions). EAS builds don't set EXPO_UPDATES_CHANNEL, so
// they are unaffected and keep using the channel from eas.json.
module.exports = ({ config }) => {
  const channel = process.env.EXPO_UPDATES_CHANNEL;
  if (channel) {
    config.updates = {
      ...(config.updates || {}),
      requestHeaders: {
        ...((config.updates && config.updates.requestHeaders) || {}),
        'expo-channel-name': channel,
      },
    };
  }
  return config;
};
