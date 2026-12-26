const path = require('path');

// npm nests this package under expo, where Jest's resolver does not look for it.
const expoModulesCore = path.dirname(
  require.resolve('expo-modules-core/package.json', {
    paths: [require.resolve('expo/package.json')],
  }),
);

module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/__tests__/**/*.test.{js,ts,tsx}'],
  resolver: 'react-native-reanimated/jest/resolver',
  setupFiles: ['react-native-gesture-handler/jestSetup', '<rootDir>/jest.setup.js'],
  moduleNameMapper: { '^expo-modules-core$': expoModulesCore },
};
