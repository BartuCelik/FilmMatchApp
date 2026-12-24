import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppPreferencesProvider } from '../src/context/AppPreferencesContext';
import HomeScreen from '../src/screens/HomeScreen';
import JoinRoomCodeScreen from '../src/screens/JoinRoomCodeScreen';
import NameScreen from '../src/screens/NameScreen';
import { clearSessionParams, getSessionParams } from '../src/store/sessionStore';
import { createMatchSession } from '../src/services/sessionService';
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
const navigation = { navigate: jest.fn(), replace: jest.fn(), reset: jest.fn(), goBack: jest.fn() };
const t = STRINGS.tr;

const open = async (element) => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppPreferencesProvider>{element}</AppPreferencesProvider>
    </SafeAreaProvider>,
  );
  await act(async () => {});
};

const press = async (title) => {
  await fireEvent.press(screen.getByText(title));
  await act(async () => {});
};

const joinWith = async (code) => {
  signInAs('partner');
  await open(<JoinRoomCodeScreen navigation={navigation} />);
  await fireEvent.changeText(screen.getByLabelText(t.join_subtitle), code);
  await press(t.join_confirm);
};

beforeEach(async () => {
  await AsyncStorage.clear();
  fakeFirestore.reset();
  jest.clearAllMocks();
  clearSessionParams();
  signInAs(null);
});

it.each([
  [t.home_create_room, 'create'],
  [t.home_join_room, 'join'],
])('asks for the name after "%s"', async (button, next) => {
  await open(<HomeScreen navigation={navigation} />);
  await press(button);

  expect(navigation.navigate).toHaveBeenCalledWith('Name', { next });
});

const enterName = async (next) => {
  await open(<NameScreen navigation={navigation} route={{ params: { next } }} />);
  await fireEvent.changeText(screen.getByLabelText(t.name_label), ' Ada ');
  await press(t.home_continue);
};

it('creates a room and keeps the name on this phone', async () => {
  await enterName('create');

  const [room] = fakeFirestore.list('sessions');
  expect(room).toMatchObject({ participants: ['me'], sessionStatus: 'waiting_for_partner' });
  expect(JSON.stringify(room)).not.toContain('Ada');
  expect(getSessionParams()).toEqual({ username: 'Ada', sessionId: room.id, code: room.code });
  expect(navigation.replace.mock.calls).toEqual([['ModeSelection']]);
});

it('says so when the room could not be created', async () => {
  fakeFirestore.failNext('addDoc');
  await enterName('create');

  expect(screen.getByText(t.home_create_error)).toBeTruthy();
  expect(navigation.replace).not.toHaveBeenCalled();
});

it('goes on to the code without creating a room', async () => {
  await enterName('join');

  expect(navigation.navigate.mock.calls).toEqual([['JoinRoomCode']]);
  expect(fakeFirestore.list('sessions')).toEqual([]);
});

it('joins the room with its code and moves to the mode selection', async () => {
  const { sessionId, sessionCode } = await createMatchSession('host');

  await joinWith(sessionCode);

  expect(fakeFirestore.read(`sessions/${sessionId}`)).toMatchObject({
    participants: ['host', 'partner'],
    sessionStatus: 'active',
  });
  expect(getSessionParams()).toMatchObject({ sessionId, code: sessionCode });
  expect(navigation.reset.mock.calls).toEqual([
    [{ index: 1, routes: [{ name: 'Home' }, { name: 'ModeSelection' }] }],
  ]);
});

it('shows an error and stays when the code is wrong', async () => {
  const { sessionId, sessionCode } = await createMatchSession('host');

  await joinWith(sessionCode === '111111' ? '222222' : '111111');

  expect(screen.getByText(t.join_not_found)).toBeTruthy();
  expect(navigation.reset).not.toHaveBeenCalled();
  expect(fakeFirestore.read(`sessions/${sessionId}`).participants).toEqual(['host']);
});

it('opens the number keyboard for the room code and accepts a pasted code with a space', async () => {
  await joinWith('123 456');

  const input = screen.getByLabelText(t.join_subtitle);
  expect(input.props).toMatchObject({ autoFocus: true, keyboardType: 'number-pad' });
  expect(input.props.value).toBe('123456');
});

it('changes the language and remembers it the next time the app opens', async () => {
  await open(<HomeScreen navigation={navigation} />);
  await press('TR');
  await press('DE');
  expect(screen.getByText(STRINGS.de.home_create_room)).toBeTruthy();
  expect(screen.queryByText('FR')).toBeNull();

  await screen.unmount();
  await open(<HomeScreen navigation={navigation} />);
  expect(screen.getByText(STRINGS.de.home_create_room)).toBeTruthy();
});
