import React from 'react';
import { Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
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
  ['uses the language of the phone on the first start', null, 'it', 'it'],
  ['is English when the phone has a language the app does not', null, 'ja', 'en'],
  ['keeps the language chosen in the app', 'de', 'it', 'de'],
  ['ignores a saved language that was removed', 'ru', 'tr', 'tr'],
])('%s', async (_name, saved, languageCode, expected) => {
  AsyncStorage.getItem.mockResolvedValue(saved);
  getLocales.mockReturnValue([{ languageCode, regionCode: 'TR' }]);
  await render(
    <AppPreferencesProvider>
      <CurrentLocale />
    </AppPreferencesProvider>,
  );
  await act(async () => {});
  expect(screen.getByText(expected)).toBeTruthy();
});
