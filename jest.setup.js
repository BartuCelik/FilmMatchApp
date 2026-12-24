// The animation runtime is native code; the library ships this stand-in for tests.
jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));
