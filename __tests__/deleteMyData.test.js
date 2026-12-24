import React from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import HomeScreen from '../src/screens/HomeScreen';
import { updateCurationResponses } from '../src/services/curationService';
import {
  createMatchSession,
  joinMatchSession,
  startNextRound,
} from '../src/services/sessionService';
import { saveVote } from '../src/services/voteService';
import { STRINGS } from '../src/i18n/strings';
import { pressInAlert } from '../test-utils/alerts';
import { deleteUser, getAuth, signInAs } from '../test-utils/fakeAuth';
import { fakeFirestore } from '../test-utils/fakeFirestore';
import { press, renderScreen } from '../test-utils/renderScreen';

const t = STRINGS.tr;

const deleteData = async () => {
  await renderScreen(<HomeScreen navigation={{ navigate: jest.fn() }} />);
  await press(t.delete_link);
  await pressInAlert(t.delete_confirm);
};

/** A room of 'me' and 'partner' in which both have answered and voted. */
const playRoom = async () => {
  const { sessionId, sessionCode } = await createMatchSession('me');
  await joinMatchSession('partner', sessionCode);
  for (const userId of ['me', 'partner']) {
    await updateCurationResponses(sessionId, userId, { taste: 'popular' });
    await saveVote({ sessionId, userId, movieId: 'heat', vote: 'like' });
  }
  fakeFirestore.update(`sessions/${sessionId}`, { moviePool: [{ id: 'heat' }] });
  return sessionId;
};

const expectDeleted = (sessionId) => {
  const room = fakeFirestore.read(`sessions/${sessionId}`);
  expect(room).toMatchObject({ isDisbanded: true, sessionStatus: 'completed' });
  expect(room).not.toHaveProperty('moviePool');
  expect(room.avatars).not.toHaveProperty('me');
  expect(room.curationResponses ?? {}).not.toHaveProperty('me');
  expect(fakeFirestore.read(`sessions/${sessionId}/votes/me`)).toBeUndefined();
};

beforeEach(async () => {
  await AsyncStorage.clear();
  fakeFirestore.reset();
  deleteUser.mockClear();
  signInAs('me');
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('deletes the answers and votes in every room, the user and what is on the phone', async () => {
  await AsyncStorage.setItem('@filmmatch/aiConsent', 'yes');
  const first = await playRoom();
  const { sessionId: second } = await startNextRound(first, 'me');

  await deleteData();

  expectDeleted(first);
  expectDeleted(second);
  expect(fakeFirestore.read(`sessions/${first}/votes/partner`).votes).toEqual({ heat: 'like' });
  expect(fakeFirestore.read(`sessions/${first}`).curationResponses).toHaveProperty('partner');
  expect(getAuth().currentUser).toBeNull();
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
  expect(Alert.alert).toHaveBeenLastCalledWith(t.delete_done);
});

it('works in a room joined with a code, and skips a room that no longer exists', async () => {
  const { sessionCode } = await createMatchSession('host');
  const joined = await joinMatchSession('me', sessionCode);
  const gone = await playRoom();
  fakeFirestore.remove(`sessions/${gone}`);

  await deleteData();

  expectDeleted(joined);
  expect(Alert.alert).toHaveBeenLastCalledWith(t.delete_done);
});

it('says so when a room could not be reached, and can be tried again', async () => {
  const sessionId = await playRoom();
  fakeFirestore.failNext('runTransaction', new Error('unavailable'));

  await deleteData();

  expect(Alert.alert).toHaveBeenLastCalledWith(t.delete_failed);
  expect(deleteUser).not.toHaveBeenCalled();

  await press(t.delete_link);
  await pressInAlert(t.delete_confirm);
  expectDeleted(sessionId);
  expect(Alert.alert).toHaveBeenLastCalledWith(t.delete_done);
});

it('does not say that the data is deleted while the user still exists', async () => {
  await playRoom();
  deleteUser.mockRejectedValueOnce(new Error('auth/network-request-failed'));

  await deleteData();

  expect(Alert.alert).toHaveBeenLastCalledWith(t.delete_failed);
  expect(await AsyncStorage.getAllKeys()).not.toEqual([]);
});

it('deletes nothing when the question is cancelled', async () => {
  const sessionId = await playRoom();
  await renderScreen(<HomeScreen navigation={{ navigate: jest.fn() }} />);
  await press(t.delete_link);
  await pressInAlert(t.leave_cancel);

  expect(fakeFirestore.read(`sessions/${sessionId}/votes/me`)).toBeDefined();
  expect(deleteUser).not.toHaveBeenCalled();
});
