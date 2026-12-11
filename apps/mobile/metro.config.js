// Expo configures Metro for pnpm/Turborepo workspaces itself (SDK 52+). This file exists so there is one obvious place to
// change it, and keeps the default behaviour.
const { getDefaultConfig } = require('expo/metro-config');
module.exports = getDefaultConfig(__dirname);
