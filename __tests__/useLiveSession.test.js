import { act, renderHook } from '@testing-library/react-native';
import { Alert, Platform } from 'react-native';
import { STRINGS } from '../src/i18n/strings';
import { AppPreferencesProvider } from '../src/context/AppPreferencesContext';
import { useLiveSession } from '../src/hooks/useLiveSession';
import { getSessionParams, setSessionParams } from '../src/store/sessionStore';
import { pressInAlert } from '../test-utils/alerts';
import { signInAs } from '../test-utils/fakeAuth';
import { fakeFirestore } from '../test-utils/fakeFirestore';

const navigation = { dispatch: jest.fn(), popToTop: jest.fn() };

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

afterEach(() => {
  jest.restoreAllMocks();
});

it('follows the room with one subscription until the screen closes', async () => {
  fakeFirestore.write('sessions/room', { sessionStatus: 'active' });
  const { result, unmount } = await openRoom();
  expect(result.current).toMatchObject({ session: { sessionStatus: 'active' }, loading: false });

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

  expect(result.current).toMatchObject({ session: null, loading: true });
  expect(navigation.dispatch).not.toHaveBeenCalled();
});

it('is not loading without a room', async () => {
  const { result } = await openRoom(null);

  expect(result.current).toMatchObject({ session: null, loading: false });
});

it("does not show the previous room's data after switching rooms", async () => {
  fakeFirestore.write('sessions/room', { code: '1' });
  const { result, rerender } = await openRoom();
  await act(async () => fakeFirestore.setOffline(true));
  await rerender({ sessionId: 'other' });

  expect(result.current).toMatchObject({ session: null, loading: true });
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

it('does not blame the partner when the question outlived its screen', async () => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  fakeFirestore.write('sessions/room', { participants: ['me', 'partner'] });
  const { result } = await openRoom();
  await act(async () => result.current.leave());
  // The partner chose a mode meanwhile, so the next screen opened behind the question.
  await openRoom();
  await pressInAlert(STRINGS.tr.room_leave);

  expect(fakeFirestore.read('sessions/room').isDisbanded).toBe(true);
  expect(navigation.popToTop).toHaveBeenCalledTimes(1);
  expect(navigation.dispatch).not.toHaveBeenCalled();
});

it.each([
  ['leaves the room when the question is confirmed', true, 1],
  ['stays in the room when the question is cancelled', false, 0],
])('in a browser, %s', async (_what, confirmed, timesHome) => {
  jest.replaceProperty(Platform, 'OS', 'web');
  window.confirm = jest.fn(() => confirmed);
  fakeFirestore.write('sessions/room', { participants: ['me', 'partner'] });
  const { result } = await openRoom();
  await act(async () => result.current.leave());

  const { leave_title, leave_body } = STRINGS.tr;
  expect(window.confirm.mock.calls).toEqual([[`${leave_title}\n\n${leave_body}`]]);
  expect(navigation.popToTop).toHaveBeenCalledTimes(timesHome);
  expect(Boolean(fakeFirestore.read('sessions/room').isDisbanded)).toBe(confirmed);
});

it('tells the guest apart from the host when the room ends', async () => {
  fakeFirestore.write('sessions/room', { hostId: 'partner', sessionStatus: 'active' });
  await openRoom();
  await act(async () => fakeFirestore.remove('sessions/room'));

  const [, ended] = navigation.dispatch.mock.calls[0][0].payload.routes;
  expect(ended.params).toEqual({ reason: 'missing', isHost: false });
});
