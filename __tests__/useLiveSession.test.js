import { act, renderHook } from '@testing-library/react-native';
import { AppPreferencesProvider } from '../src/context/AppPreferencesContext';
import { useLiveSession } from '../src/hooks/useLiveSession';
import { getSessionParams, setSessionParams } from '../src/store/sessionStore';
import { signInAs } from '../test-utils/fakeAuth';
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
  signInAs('me');
  jest.clearAllMocks();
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
  expect(navigation.dispatch).not.toHaveBeenCalled();
});

it('keeps loading, without ending the room, until the server has answered', async () => {
  fakeFirestore.setOffline(true);
  const { result } = await openRoom();

  expect(result.current).toEqual({ session: null, loading: true });
  expect(navigation.dispatch).not.toHaveBeenCalled();
});

it('is not loading without a room', async () => {
  const { result } = await openRoom(null);

  expect(result.current).toEqual({ session: null, loading: false });
});

it("does not show the previous room's data after switching rooms", async () => {
  fakeFirestore.write('sessions/room', { code: '1' });
  const { result, rerender } = await openRoom();
  await act(async () => fakeFirestore.setOffline(true));
  await rerender({ sessionId: 'other' });

  expect(result.current).toEqual({ session: null, loading: true });
});

it.each([
  ['is disbanded', 'ended', () => fakeFirestore.update('sessions/room', { isDisbanded: true })],
  [
    'is completed',
    'ended',
    () => fakeFirestore.update('sessions/room', { sessionStatus: 'completed' }),
  ],
  ['is deleted', 'missing', () => fakeFirestore.remove('sessions/room')],
  ['cannot be read any more', 'missing', () => fakeFirestore.failListeners()],
])('leaves the room once when it %s', async (_case, reason, endRoom) => {
  fakeFirestore.write('sessions/room', { hostId: 'me', sessionStatus: 'active' });
  await openRoom();
  await act(async () => endRoom());
  await act(async () => fakeFirestore.write('sessions/room', { sessionStatus: 'completed' }));

  expect(getSessionParams()).toEqual({});
  expect(navigation.dispatch).toHaveBeenCalledTimes(1);
  expect(navigation.dispatch.mock.calls[0][0]).toMatchObject({
    type: 'RESET',
    payload: {
      index: 1,
      routes: [{ name: 'Home' }, { name: 'RoomEnded', params: { reason, isHost: true } }],
    },
  });
});

it('tells the guest apart from the host when the room ends', async () => {
  fakeFirestore.write('sessions/room', { hostId: 'partner', sessionStatus: 'active' });
  await openRoom();
  await act(async () => fakeFirestore.remove('sessions/room'));

  const [, ended] = navigation.dispatch.mock.calls[0][0].payload.routes;
  expect(ended.params).toEqual({ reason: 'missing', isHost: false });
});
