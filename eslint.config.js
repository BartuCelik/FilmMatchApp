const { defineConfig, globalIgnores } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier/flat');
const globals = require('globals');

module.exports = defineConfig([
  globalIgnores(['dist/', '.expo/', '**/node_modules/', 'worker/.wrangler/']),
  expoConfig,
  prettierConfig,
  {
    files: ['__tests__/**', 'test-utils/**', 'jest.setup.js'],
    languageOptions: { globals: globals.jest },
  },
  {
    // Installed separately from the app, so the import resolver cannot see its packages.
    files: ['firestore-tests/**'],
    rules: { 'import/no-unresolved': 'off' },
  },
]);
