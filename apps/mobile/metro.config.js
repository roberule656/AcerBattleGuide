const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
const existingAssetExts = config.resolver.assetExts || [];
config.resolver.assetExts = Array.from(new Set([...existingAssetExts, 'sqlite', 'wasm']));
if (Array.isArray(config.resolver.sourceExts)) {
  config.resolver.sourceExts = config.resolver.sourceExts.filter((ext) => ext !== 'wasm');
}

const previousEnhanceMiddleware = config.server?.enhanceMiddleware;
config.server = {
  ...config.server,
  enhanceMiddleware: (middleware, metroServer) => {
    const enhanced = previousEnhanceMiddleware
      ? previousEnhanceMiddleware(middleware, metroServer)
      : middleware;
    return (req, res, next) => {
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
      res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
      return enhanced(req, res, next);
    };
  },
};

module.exports = config;
