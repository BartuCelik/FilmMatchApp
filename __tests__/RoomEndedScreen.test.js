import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import RoomEndedScreen from '../src/screens/RoomEndedScreen';
import { STRINGS } from '../src/i18n/strings';
import { renderScreen } from '../test-utils/renderScreen';

const navigation = { replace: jest.fn(), popToTop: jest.fn() };
const t = STRINGS.tr;

const open = async (params) => {
  await renderScreen(<RoomEndedScreen navigation={navigation} route={{ params }} />);
};

/** The names on the two halves of the ticket, from left to right. */
const halves = () =>
  screen
    .getAllByText(new RegExp(`^(\\?|${t.person_you}|${t.person_partner})$`), {
      includeHiddenElements: true,
    })
    .map((node) => node.children.join(''));

beforeEach(() => {
  jest.clearAllMocks();
});

it.each([
  ['ended', t.session_ended_title, t.session_ended_body],
  ['missing', t.session_missing_title, t.session_missing_body],
])('says why the room is gone when it is %s', async (reason, title, body) => {
  await open({ reason, isHost: true });

  expect(screen.getByText(title)).toBeTruthy();
  expect(screen.getByText(body)).toBeTruthy();
});

it.each([
  ['host', true, [t.person_you, '?']],
  ['guest', false, ['?', t.person_you]],
])('shows the %s the half of the partner as missing', async (_who, isHost, names) => {
  await open({ reason: 'ended', isHost });

  expect(halves()).toEqual(names);
});

it('leads to a new room or back home', async () => {
  await open({ reason: 'ended', isHost: true });

  await fireEvent.press(screen.getByRole('button', { name: t.session_new_room }));
  expect(navigation.replace.mock.calls).toEqual([['Name', { next: 'create' }]]);

  await fireEvent.press(screen.getByRole('button', { name: t.session_home }));
  expect(navigation.popToTop).toHaveBeenCalledTimes(1);
});
