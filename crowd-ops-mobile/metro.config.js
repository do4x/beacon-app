// Metro config: the staff app reuses the web app's pure logic (incidents, chat, venue, mock data)
// straight from ../crowd-ops/src, so dispatch rules and mock data live in one place.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const appRoot = __dirname;
const webRoot = path.resolve(appRoot, '../crowd-ops');
const webSync = path.join(webRoot, 'src/incidents/sync.js');
const nativeSync = path.join(appRoot, 'src/sync.js');

const config = getDefaultConfig(appRoot);

// Watch only the shared source and the map image, not the web app's node_modules.
config.watchFolders = [path.join(webRoot, 'src'), path.join(webRoot, 'public/map')];

const resolveDefault = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = resolveDefault || context.resolveRequest;
  const fromWeb = context.originModulePath.startsWith(webRoot + path.sep);

  if (fromWeb && moduleName.startsWith('.')) {
    // The web sync uses BroadcastChannel and Vite's HMR socket; swap in the native transport.
    if (path.resolve(path.dirname(context.originModulePath), moduleName) === webSync) {
      return { type: 'sourceFile', filePath: nativeSync };
    }
  }
  if (fromWeb && !moduleName.startsWith('.') && !path.isAbsolute(moduleName)) {
    // Packages (react, ...) always come from this app, never from ../crowd-ops/node_modules:
    // two copies of React would break hooks.
    return resolve({ ...context, originModulePath: path.join(appRoot, 'index.js') }, moduleName, platform);
  }
  return resolve(context, moduleName, platform);
};

module.exports = config;
