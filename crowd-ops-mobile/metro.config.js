// Metro config: Expo's defaults. The app no longer reads ../crowd-ops; all data comes from apps/server.
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
