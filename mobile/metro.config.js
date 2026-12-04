const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Expo watches only mobile/ and the root node_modules/. shared/ isn't a
// workspace package, so watch it too: edits there then reload the app while
// `expo start` runs. A one-off export resolves it without this.
config.watchFolders = [
  ...config.watchFolders,
  path.resolve(__dirname, "../shared"),
];

// shared/ imports "./x.js" for the server's Node ESM, but the file on disk is
// x.ts. When a relative .js import doesn't resolve, try it without the .js,
// so Metro's usual extensions find the .ts file (as jest.config.js does).
config.resolver.resolveRequest = (context, moduleName, platform) => {
  try {
    return context.resolveRequest(context, moduleName, platform);
  } catch (err) {
    if (/^\.{1,2}\/.*\.js$/.test(moduleName)) {
      return context.resolveRequest(
        context,
        moduleName.slice(0, -".js".length),
        platform,
      );
    }
    throw err;
  }
};

module.exports = config;
