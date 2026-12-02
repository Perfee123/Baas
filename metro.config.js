const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const CLERK_OPTIONAL_SPECS = new Set(['NativeClerkModule', 'NativeClerkGoogleSignIn']);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const normalizedOrigin = context.originModulePath.replace(/\\/g, '/');

  if (
    platform &&
    platform !== 'web' &&
    normalizedOrigin.includes('/@clerk/expo/') &&
    moduleName.startsWith('../specs/')
  ) {
    const specName = moduleName.slice('../specs/'.length);
    if (CLERK_OPTIONAL_SPECS.has(specName)) {
      return {
        type: 'sourceFile',
        filePath: path.resolve(
          __dirname,
          'node_modules',
          '@clerk',
          'expo',
          'dist',
          'specs',
          `${specName}.js`
        ),
      };
    }
  }

  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
