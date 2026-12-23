import { Alert } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { AppPreferencesProvider } from '../src/context/AppPreferencesContext';
import { useLiveSession } from '../src/hooks/useLiveSession';
import { getSessionParams, setSessionParams } from '../src/store/sessionStore';
import { fakeFirestore } from '../test-utils/fakeFirestore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('firebase/app', () => ({ initializeApp: () => ({}), getApps: () => [] }));
jest.mock('firebase/auth', () => require('../test-utils/fakeAuth'));
jest.mock('firebase/firestore', () => require('../test-utils/fakeFirestore'));

const navigation = { dispatch: jest.fn() };

const openRoom = async (sessionId = 'room') => {
  const view = await renderHook((props) => useLiveSession(navigation, props.sessionId), {
    initialProps: { sessionId },
    wrapper: AppPreferencesProvider,
  });
  await act(async () => {});
  return view;
};

beforeEach(() => {
  fakeFirestore.reset();
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  setSessionParams({ sessionId: 'room' });
});

it('follows the room with one subscription until the screen closes', async () => {
  fakeFirestore.write('sessions/room', { sessionStatus: 'active' });
  const { result, unmount } = await openRoom();
  expect(result.current).toEqual({ session: { sessionStatus: 'active' }, loading: false });

  await act(async () => fakeFirestore.update('sessions/room', { selectedMode: 'tv' }));
  expect(result.current.session.selectedMode).toBe('tv');
  expect(fakeFirestore.listenerCount()).toBe(1);

  await unmount();
  expect(fakeFirestore.listenerCount()).toBe(0);
  expect(Alert.alert).not.toHaveBeenCalled();
});

it('keeps loading, without an alert, until the server has answered', async () => {
  fakeFirestore.setOffline(true);
  const { result } = await openRoom();

  expect(result.current).toEqual({ session: null, loading: true });
  expect(Alert.alert).not.toHaveBeenCalled();
});

it('is not loading without a room', async () => {
  const { result } = await openRoom(null);

  expect(result.current).toEqual({ session: null, loading: false });
});

it("does not show the previous room's data after switching rooms", async () => {
  fakeFirestore.write('sessions/room', { code: '1' });
  const { result, rerender } = await openRoom();
  fakeFirestore.setOffline(true);
  await rerender({ sessionId: 'other' });

  expect(result.current).toEqual({ session: null, loading: true });
});

it.each([
  ['is disbanded', () => fakeFirestore.update('sessions/room', { isDisbanded: true })],
  ['is completed', () => fakeFirestore.update('sessions/room', { sessionStatus: 'completed' })],
  ['is deleted', () => fakeFirestore.remove('sessions/room')],
  ['cannot be read any more', () => fakeFirestore.failListeners()],
])('alerts once and returns to Home when the room %s', async (_case, endRoom) => {
  fakeFirestore.write('sessions/room', { sessionStatus: 'active' });
  await openRoom();
  await act(async () => endRoom());
  await act(async () => fakeFirestore.write('sessions/room', { sessionStatus: 'completed' }));

  expect(Alert.alert).toHaveBeenCalledTimes(1);
  const [, , [button], options] = Alert.alert.mock.calls[0];
  expect(options).toEqual({ cancelable: false });
  expect(navigation.dispatch).not.toHaveBeenCalled();

  await act(async () => button.onPress());
  expect(getSessionParams()).toEqual({});
  expect(navigation.dispatch.mock.calls[0][0]).toMatchObject({
    type: 'RESET',
    payload: { index: 0, routes: [{ name: 'Home' }] },
  });
});
