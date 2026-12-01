const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.unstable_enablePackageExports = true;

// Firebase: the compat API (used for Firestore/Auth calls) and the modular
// initializeAuth (used for persistent sign-in on React Native) must share ONE
// copy of @firebase/app and @firebase/auth. Without this, Metro bundles two
// copies (browser + react-native builds) and the saved session never attaches.
const nm = (p) => path.join(__dirname, 'node_modules', p);
const authDir = nm('firebase/node_modules/@firebase/auth/dist/rn');
const FIREBASE_PINS = {
  '@firebase/app': nm('@firebase/app/dist/esm/index.esm2017.js'),
  '@firebase/component': nm('@firebase/component/dist/esm/index.esm2017.js'),
  '@firebase/logger': nm('@firebase/logger/dist/esm/index.esm2017.js'),
  '@firebase/util': nm('@firebase/util/dist/index.esm2017.js'),
  '@firebase/auth': path.join(authDir, 'index.js'),
  '@firebase/auth/internal': path.join(authDir, 'internal.js'),
};
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform !== 'web' && FIREBASE_PINS[moduleName]) {
    return { type: 'sourceFile', filePath: FIREBASE_PINS[moduleName] };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
