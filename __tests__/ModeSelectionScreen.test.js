import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppPreferencesProvider } from '../src/context/AppPreferencesContext';
import ModeSelectionScreen from '../src/screens/ModeSelectionScreen';
import { clearSessionParams, getSessionParams, setSessionParams } from '../src/store/sessionStore';
import { setSessionPlatform } from '../src/services/sessionService';
import { STRINGS } from '../src/i18n/strings';
import { signInAs } from '../test-utils/fakeAuth';
import { fakeFirestore } from '../test-utils/fakeFirestore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('firebase/app', () => ({ initializeApp: () => ({}), getApps: () => [] }));
jest.mock('firebase/auth', () => require('../test-utils/fakeAuth'));
jest.mock('firebase/firestore', () => require('../test-utils/fakeFirestore'));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const navigation = { replace: jest.fn(), navigate: jest.fn(), dispatch: jest.fn() };
const t = STRINGS.tr;

const openRoom = async (room) => {
  fakeFirestore.write('sessions/room', {
    participants: ['host', 'partner'],
    sessionStatus: 'active',
    aiStatus: 'idle',
    ...room,
  });
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppPreferencesProvider>
        <ModeSelectionScreen navigation={navigation} />
      </AppPreferencesProvider>
    </SafeAreaProvider>,
  );
  await act(async () => {});
};

const press = async (title) => {
  await fireEvent.press(screen.getByText(title));
  await act(async () => {});
};

const storedMode = () => fakeFirestore.read('sessions/room').selectedMode;

beforeEach(() => {
  fakeFirestore.reset();
  jest.clearAllMocks();
  signInAs('host');
  clearSessionParams();
  setSessionParams({ sessionId: 'room', code: '123456' });
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('blocks the mode buttons until a partner joins', async () => {
  await openRoom({ participants: ['host'], sessionStatus: 'waiting_for_partner' });
  await press(t.mode_movie_title);
  expect(storedMode()).toBeUndefined();

  await act(async () => {
    fakeFirestore.update('sessions/room', { participants: ['host', 'partner'] });
  });
  await press(t.mode_movie_title);
  expect(storedMode()).toBe('movie');
});

it.each([
  ['ai', t.mode_ai_title, 'AiCurationQuestions'],
  ['movie', t.mode_movie_title, 'Match'],
  ['tv', t.mode_tv_title, 'Match'],
  ['cinema', t.mode_cinema_title, 'Match'],
])('stores the chosen mode %s and moves on', async (mode, title, target) => {
  await openRoom();
  expect(navigation.replace).not.toHaveBeenCalled();

  await press(title);

  expect(storedMode()).toBe(mode);
  expect(navigation.replace.mock.calls.map(([name]) => name)).toEqual([target]);
});

it('follows the choice of the partner', async () => {
  await openRoom();

  await act(async () => {
    fakeFirestore.update('sessions/room', { selectedMode: 'tv' });
  });

  expect(navigation.replace.mock.calls.map(([name]) => name)).toEqual(['Match']);
  expect(getSessionParams().mode).toBe('tv');
});

it('keeps the choice of the partner when this phone presses another mode afterwards', async () => {
  await openRoom({ selectedMode: 'tv' });

  await press(t.mode_ai_title);

  expect(storedMode()).toBe('tv');
  expect(navigation.replace.mock.calls.map(([name]) => name)).toEqual(['Match']);
  expect(getSessionParams().mode).toBe('tv');
});

it('leads back home when the session has ended', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await openRoom();
  expect(alert).not.toHaveBeenCalled();

  await act(async () => {
    fakeFirestore.update('sessions/room', { isDisbanded: true, sessionStatus: 'completed' });
  });
  const [confirm] = alert.mock.calls[0][2];
  await act(async () => confirm.onPress());

  expect(navigation.dispatch).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'RESET',
      payload: expect.objectContaining({ index: 0, routes: [{ name: 'Home' }] }),
    }),
  );
});

it('shares the chosen platforms between both phones', async () => {
  await openRoom();
  const netflix = () => screen.getByRole('checkbox', { name: 'Netflix' });

  await press('Netflix');
  await act(async () => {
    fakeFirestore.update('sessions/room', { platforms: [8, 337] });
  });
  expect(netflix()).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Disney+' })).toBeChecked();

  await press('Netflix');
  expect(netflix()).not.toBeChecked();
  expect(fakeFirestore.read('sessions/room').platforms).toEqual([337]);
});

it('ignores a platform that arrives after the mode was chosen, so the list stays the same', async () => {
  await openRoom({ selectedMode: 'movie', platforms: [8] });
  await setSessionPlatform('room', 337, true);

  expect(fakeFirestore.read('sessions/room').platforms).toEqual([8]);
});

it('says so when the platforms could not be saved', async () => {
  await openRoom();
  fakeFirestore.failNext('runTransaction');
  await press('Netflix');

  expect(screen.getByText(t.mode_platforms_failed)).toBeTruthy();
});
