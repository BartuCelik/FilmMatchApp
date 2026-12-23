import React from 'react';
import { Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen } from '@testing-library/react-native';
import { AppPreferencesProvider, useAppPreferences } from '../src/context/AppPreferencesContext';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

function CurrentLocale() {
  return <Text>{useAppPreferences().locale}</Text>;
}

it.each([
  ['restores a supported language', 'de', 'de'],
  ['falls back to Turkish when the saved language was removed', 'ru', 'tr'],
])('%s', async (_name, saved, expected) => {
  AsyncStorage.getItem.mockResolvedValue(saved);
  await render(
    <AppPreferencesProvider>
      <CurrentLocale />
    </AppPreferencesProvider>,
  );
  await act(async () => {});
  expect(screen.getByText(expected)).toBeTruthy();
});
