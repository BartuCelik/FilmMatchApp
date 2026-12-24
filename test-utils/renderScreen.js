import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppPreferencesProvider } from '../src/context/AppPreferencesContext';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

/** Renders a screen inside the app's providers and waits for its first data. */
export const renderScreen = async (element) => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppPreferencesProvider>{element}</AppPreferencesProvider>
    </SafeAreaProvider>,
  );
  await act(async () => {});
};

/** Presses what shows this text and waits for what follows. */
export const press = async (text) => {
  await fireEvent.press(screen.getByText(text));
  await act(async () => {});
};
