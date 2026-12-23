import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AVATAR_CHOICES } from '../src/constants/avatars';
import { AppPreferencesProvider } from '../src/context/AppPreferencesContext';
import HomeScreen from '../src/screens/HomeScreen';
import JoinRoomCodeScreen from '../src/screens/JoinRoomCodeScreen';
import { clearSessionParams, getSessionParams } from '../src/services/navigationService';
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
const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const t = STRINGS.tr;
const [avatar] = AVATAR_CHOICES;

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
  await open(
    <JoinRoomCodeScreen
      navigation={navigation}
      route={{ params: { username: 'Ada', avatarId: avatar.id } }}
    />,
  );
  await fireEvent.changeText(screen.getByDisplayValue(''), code);
  await press(t.join_confirm);
};

beforeEach(() => {
  fakeFirestore.reset();
  jest.clearAllMocks();
  clearSessionParams();
  signInAs(null);
});

it('creates a room from Home and moves to the mode selection', async () => {
  await open(<HomeScreen navigation={navigation} />);
  await fireEvent.changeText(screen.getByPlaceholderText(t.home_name_placeholder), 'Ada');
  await press(avatar.emoji);
  await press(t.home_continue);
  await press(t.home_create_room);

  const [room] = fakeFirestore.list('sessions');
  expect(room).toMatchObject({ participants: ['me'], sessionStatus: 'waiting_for_partner' });
  expect(getSessionParams()).toMatchObject({ sessionId: room.id, code: room.code });
  expect(navigation.navigate.mock.calls.map(([name]) => name)).toEqual(['ModeSelection']);
});

it('joins the room with its code and moves to the mode selection', async () => {
  const { sessionId, sessionCode } = await createMatchSession('host', avatar.id);

  await joinWith(sessionCode);

  expect(fakeFirestore.read(`sessions/${sessionId}`)).toMatchObject({
    participants: ['host', 'partner'],
    sessionStatus: 'active',
  });
  expect(getSessionParams()).toMatchObject({ sessionId, code: sessionCode });
  expect(navigation.navigate.mock.calls.map(([name]) => name)).toEqual(['ModeSelection']);
});

it('shows an error and stays when the code is wrong', async () => {
  const { sessionId, sessionCode } = await createMatchSession('host', avatar.id);

  await joinWith(sessionCode === '111111' ? '222222' : '111111');

  // The service message is not in STRINGS yet; both wordings are accepted.
  expect(screen.getByText(/bulunamadı|katılınamadı/)).toBeTruthy();
  expect(navigation.navigate).not.toHaveBeenCalled();
  expect(fakeFirestore.read(`sessions/${sessionId}`).participants).toEqual(['host']);
});
