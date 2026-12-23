import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppPreferencesProvider } from '../src/context/AppPreferencesContext';
import AiCurationQuestionsScreen from '../src/screens/AiCurationQuestionsScreen';
import { generateAiPool } from '../src/services/sessionService';
import { STRINGS } from '../src/i18n/strings';
import { signInAs } from '../test-utils/fakeAuth';
import { Timestamp, fakeFirestore } from '../test-utils/fakeFirestore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('firebase/app', () => ({ initializeApp: () => ({}), getApps: () => [] }));
jest.mock('firebase/auth', () => require('../test-utils/fakeAuth'));
jest.mock('firebase/firestore', () => require('../test-utils/fakeFirestore'));
jest.mock('../src/services/sessionService', () => ({
  ...jest.requireActual('../src/services/sessionService'),
  generateAiPool: jest.fn(),
}));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const answer = { submittedAt: Timestamp.fromMillis(1) };
const navigation = { replace: jest.fn(), dispatch: jest.fn() };

const openAs = async (uid, room) => {
  signInAs(uid);
  fakeFirestore.write('sessions/room', {
    participants: ['host', 'partner'],
    sessionStatus: 'active',
    selectedMode: 'ai',
    aiStatus: 'idle',
    ...room,
  });
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppPreferencesProvider>
        <AiCurationQuestionsScreen
          navigation={navigation}
          route={{ params: { sessionId: 'room' } }}
        />
      </AppPreferencesProvider>
    </SafeAreaProvider>,
  );
  await act(async () => {});
};

beforeEach(() => {
  fakeFirestore.reset();
  jest.clearAllMocks();
  generateAiPool.mockResolvedValue(undefined);
});

it('lets the partner start the generation when the host has left', async () => {
  await openAs('partner', { curationResponses: { host: answer, partner: answer } });

  expect(generateAiPool).toHaveBeenCalledWith('room', 'partner', 'tr');
});

it('starts only once every answer is confirmed by the server', async () => {
  await openAs('host', { curationResponses: { host: { submittedAt: null }, partner: answer } });
  expect(generateAiPool).not.toHaveBeenCalled();

  await act(async () => {
    fakeFirestore.update('sessions/room', { 'curationResponses.host': answer });
  });
  expect(generateAiPool).toHaveBeenCalledTimes(1);
});

it('offers a retry when the generation could not be started', async () => {
  generateAiPool.mockRejectedValue(new Error('offline'));
  await openAs('host', { curationResponses: { host: answer, partner: answer } });

  await waitFor(() => expect(screen.getByText(STRINGS.tr.curation_retry)).toBeTruthy());
});
