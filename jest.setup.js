// The animation runtime is native code; the library ships this stand-in for tests.
jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));

// No test reaches a real device storage or Firebase project.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('firebase/app', () => ({ initializeApp: () => ({}), getApps: () => [] }));
jest.mock('firebase/auth', () => require('./test-utils/fakeAuth'));
jest.mock('firebase/firestore', () => require('./test-utils/fakeFirestore'));
jest.mock('expo-network', () => require('./test-utils/fakeNetwork'));
jest.mock('expo-localization', () => ({
  getLocales: jest.fn(() => [{ languageCode: 'tr', regionCode: 'TR' }]),
  getCalendars: jest.fn(() => [{ timeZone: null }]),
}));
