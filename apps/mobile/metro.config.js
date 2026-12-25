const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// The shared package names its files ".js", as the server needs, though they are TypeScript.
config.resolver.resolveRequest = (context, name, platform) => {
  if (name.startsWith("./") && name.endsWith(".js") && context.originModulePath.includes("/packages/shared/")) {
    return context.resolveRequest(context, name.slice(0, -3), platform);
  }
  return context.resolveRequest(context, name, platform);
};
module.exports = config;
