const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

module.exports = (() => {
  const config = getDefaultConfig(__dirname);
  config.maxWorkers = 2;
  return withNativeWind(config, { input: "./global.css", inlineRem: 16 });
})();
