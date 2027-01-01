import React from 'react';
import { Alert, BackHandler, Share } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import ModeSelectionScreen from '../src/screens/ModeSelectionScreen';
import { clearSessionParams, setSessionParams } from '../src/store/sessionStore';
import { setSessionPlatform } from '../src/services/sessionService';
import { STRINGS } from '../src/i18n/strings';
import { pressInAlert } from '../test-utils/alerts';
import { signInAs } from '../test-utils/fakeAuth';
import { fakeFirestore } from '../test-utils/fakeFirestore';
import { press, renderScreen } from '../test-utils/renderScreen';

const navigation = { replace: jest.fn(), popToTop: jest.fn(), dispatch: jest.fn() };
const t = STRINGS.tr;

const openRoom = async (room, params) => {
  fakeFirestore.write('sessions/room', {
    hostId: 'host',
    participants: ['host', 'partner'],
    code: '123456',
    sessionStatus: 'active',
    aiStatus: 'idle',
    ...room,
  });
  await renderScreen(<ModeSelectionScreen navigation={navigation} route={{ params }} />);
};

const storedMode = () => fakeFirestore.read('sessions/room').selectedMode;

beforeEach(() => {
  fakeFirestore.reset();
  jest.clearAllMocks();
  signInAs('host');
  clearSessionParams();
  setSessionParams({ sessionId: 'room' });
});

afterEach(() => {
  jest.restoreAllMocks();
});

it('shows the code to send until a partner joins, then the modes', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({});
  await openRoom({ participants: ['host'], sessionStatus: 'waiting_for_partner' });
  expect(screen.getByText('123 456')).toBeTruthy();
  expect(screen.queryByText(t.mode_movie_title)).toBeNull();
  await press(t.wait_share);
  expect(share.mock.calls[0][0].message).toContain('123456');

  await act(async () => {
    fakeFirestore.update('sessions/room', { participants: ['host', 'partner'] });
  });
  await press(t.mode_movie_title);
  expect(storedMode()).toBe('movie');
});

it('says in a next round that the partner has to press the button too', async () => {
  await openRoom(
    { participants: ['host'], sessionStatus: 'waiting_for_partner' },
    { nextRound: true },
  );

  expect(screen.getByRole('header', { name: t.round_wait_title })).toBeTruthy();
  expect(screen.getByText('123 456')).toBeTruthy();
  expect(screen.getByText(t.round_wait_hint)).toBeTruthy();
  expect(screen.queryByText(t.wait_title)).toBeNull();
  expect(screen.queryByText(t.wait_hint)).toBeNull();
});

it.each([
  ['host', `${t.person_you}, ${t.person_partner}`],
  ['partner', `${t.person_partner}, ${t.person_you}`],
])('shows the host first, seen from the phone of the %s', async (uid, label) => {
  signInAs(uid);
  await openRoom();

  expect(screen.getByLabelText(label)).toBeTruthy();
});

it.each(['host', 'partner'])('shows only your own initial on the phone of the %s', async (uid) => {
  signInAs(uid);
  setSessionParams({ username: 'irem' });
  await openRoom();

  // Turkish has a dotted capital letter of its own.
  expect(screen.getByText('İ')).toBeTruthy();
  expect(screen.queryByText(t.person_partner[0])).toBeNull();
});

it.each([
  ['ai', t.mode_ai_title, 'AiCurationQuestions'],
  ['movie', t.mode_movie_title, 'Swipe'],
  ['tv', t.mode_tv_title, 'Swipe'],
  ['cinema', t.mode_cinema_title, 'Swipe'],
])('stores the chosen mode %s and moves on', async (mode, title, target) => {
  await openRoom();
  expect(navigation.replace).not.toHaveBeenCalled();

  await press(title);

  expect(storedMode()).toBe(mode);
  expect(navigation.replace.mock.calls.map(([name]) => name)).toEqual([target]);
});

it('draws the ticket of the AI mode once its size is known', async () => {
  await openRoom();
  const ticket = screen.getByRole('button', { name: new RegExp(t.mode_ai_title) });
  expect(screen.queryByTestId('glowing-paper')).toBeNull();

  await fireEvent(ticket, 'layout', { nativeEvent: { layout: { width: 346, height: 136 } } });

  expect(screen.getByTestId('glowing-paper')).toBeTruthy();
  await press(t.mode_ai_title);
  expect(storedMode()).toBe('ai');
});

it('follows the choice of the partner', async () => {
  await openRoom();

  await act(async () => {
    fakeFirestore.update('sessions/room', { selectedMode: 'tv' });
  });

  expect(storedMode()).toBe('tv');
  expect(navigation.replace.mock.calls.map(([name]) => name)).toEqual(['Swipe']);
});

it('keeps the choice of the partner when this phone presses another mode afterwards', async () => {
  await openRoom({ selectedMode: 'tv' });

  await press(t.mode_ai_title);

  expect(storedMode()).toBe('tv');
  expect(navigation.replace.mock.calls.map(([name]) => name)).toEqual(['Swipe']);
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

it.each([
  ['TR', true],
  ['DE', false],
  [undefined, true],
])('for a room in %s, offers the Turkish platforms: %s', async (region, offered) => {
  await openRoom(region ? { region } : {});

  expect(screen.queryByRole('checkbox', { name: 'TOD' }) !== null).toBe(offered);
  expect(screen.getByRole('checkbox', { name: 'Netflix' })).toBeTruthy();
  expect(screen.getByText(t.swipe_source)).toBeTruthy();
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

it('says so when the mode could not be saved, and lets the user choose again', async () => {
  await openRoom();
  fakeFirestore.failNext('runTransaction');
  await press(t.mode_movie_title);

  expect(screen.getByText(t.mode_save_failed)).toBeTruthy();
  expect(screen.queryByRole('button', { selected: true })).toBeNull();
  expect(navigation.replace).not.toHaveBeenCalled();

  await press(t.mode_movie_title);
  expect(storedMode()).toBe('movie');
  expect(screen.queryByText(t.mode_save_failed)).toBeNull();
});

it('does not move on to the films of a room that has ended', async () => {
  await openRoom({ sessionStatus: 'completed', selectedMode: 'movie' });

  expect(navigation.replace).not.toHaveBeenCalled();
  expect(navigation.dispatch).toHaveBeenCalledTimes(1);
});

describe('leaving the room', () => {
  const leave = () => fireEvent.press(screen.getByRole('button', { name: t.room_leave }));
  const room = () => fakeFirestore.read('sessions/room');

  beforeEach(() => jest.spyOn(Alert, 'alert').mockImplementation(() => {}));

  it('asks first, then ends the room for both without telling this person that it ended', async () => {
    await openRoom();
    await leave();
    expect(Alert.alert).toHaveBeenCalledWith(t.leave_title, t.leave_body, expect.any(Array));
    expect(navigation.popToTop).not.toHaveBeenCalled();

    await pressInAlert(t.room_leave);

    expect(room()).toMatchObject({ sessionStatus: 'completed', isDisbanded: true });
    expect(navigation.popToTop).toHaveBeenCalledTimes(1);
    expect(navigation.dispatch).not.toHaveBeenCalled();
  });

  it('stays when the question is cancelled', async () => {
    await openRoom();
    await leave();
    await pressInAlert(t.leave_cancel);

    expect(room().sessionStatus).toBe('active');
    expect(navigation.popToTop).not.toHaveBeenCalled();
  });

  it('does not ask while nobody else is in the room, but closes it', async () => {
    await openRoom({ participants: ['host'], sessionStatus: 'waiting_for_partner' });
    await leave();

    expect(Alert.alert).not.toHaveBeenCalled();
    expect(room().sessionStatus).toBe('completed');
    expect(navigation.popToTop).toHaveBeenCalledTimes(1);
  });

  it('does nothing more when the partner has left while the question was open', async () => {
    await openRoom();
    await leave();
    await act(async () => fakeFirestore.update('sessions/room', { sessionStatus: 'completed' }));
    await pressInAlert(t.room_leave);

    expect(navigation.dispatch).toHaveBeenCalledTimes(1);
    expect(navigation.popToTop).not.toHaveBeenCalled();
  });

  it("asks when Android's back button is pressed", async () => {
    const spy = jest.spyOn(BackHandler, 'addEventListener');
    await openRoom();
    const [, goBack] = spy.mock.calls.at(-1);
    await act(async () => expect(goBack()).toBe(true));

    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });
});
