import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppPreferencesProvider } from '../src/context/AppPreferencesContext';
import SwipeScreen from '../src/screens/SwipeScreen';
import { clearSessionParams } from '../src/services/navigationService';
import { STRINGS } from '../src/i18n/strings';
import { signInAs } from '../test-utils/fakeAuth';
import { fakeFirestore } from '../test-utils/fakeFirestore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('firebase/app', () => ({ initializeApp: () => ({}), getApps: () => [] }));
jest.mock('firebase/auth', () => require('../test-utils/fakeAuth'));
jest.mock('firebase/firestore', () => require('../test-utils/fakeFirestore'));
jest.mock('../src/services/api', () => ({
  fetchContent: jest.fn(async () => []),
  fetchContentDetails: jest.fn(async () => null),
}));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const navigation = { goBack: jest.fn(), dispatch: jest.fn() };
const t = STRINGS.tr;
const heat = { id: 'heat', title: 'Heat', overview: 'A heist.' };
const alien = { id: 'alien', title: 'Alien', overview: 'A ship.' };

const openRoom = async (room) => {
  fakeFirestore.write('sessions/room', {
    participants: ['me', 'partner'],
    sessionStatus: 'active',
    selectedMode: 'ai',
    aiStatus: 'ready',
    moviePool: [heat, alien],
    ...room,
  });
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppPreferencesProvider>
        <SwipeScreen navigation={navigation} route={{ params: { sessionId: 'room' } }} />
      </AppPreferencesProvider>
    </SafeAreaProvider>,
  );
  await act(async () => {});
  // The deck is drawn once its area has been measured.
  const measured = screen.container.queryAll((node) => Boolean(node.props.onLayout));
  for (const node of measured) {
    await fireEvent(node, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 354, height: 600 } },
    });
  }
};

const vote = async (label) => {
  await fireEvent.press(screen.getByRole('button', { name: label }));
  // Long enough for the card to leave, short enough for messages to stay on screen.
  await act(async () => jest.advanceTimersByTime(500));
};

const votesOf = (uid) => fakeFirestore.read(`sessions/room/votes/${uid}`)?.votes;

beforeEach(() => {
  jest.useFakeTimers();
  fakeFirestore.reset();
  jest.clearAllMocks();
  clearSessionParams();
  signInAs('me');
});

afterEach(() => {
  jest.useRealTimers();
});

it.each([
  ['like', t.swipe_like],
  ['dislike', t.swipe_dislike],
])('stores a %s under the vote document of this user', async (stored, label) => {
  await openRoom();
  expect(screen.getByText('Heat')).toBeTruthy();

  await vote(label);

  expect(votesOf('me')).toEqual({ heat: stored });
  expect(votesOf('partner')).toBeUndefined();
  expect(screen.getByText('Alien')).toBeTruthy();
});

it('keeps earlier votes when the next film is voted on', async () => {
  await openRoom();

  await vote(t.swipe_like);
  await vote(t.swipe_dislike);

  expect(votesOf('me')).toEqual({ heat: 'like', alien: 'dislike' });
});

it('reports a film both people liked as a match', async () => {
  fakeFirestore.write('sessions/room/votes/partner', { votes: { heat: 'like' } });
  await openRoom();

  await vote(t.swipe_like);

  expect(screen.getByText(t.swipe_match_title)).toBeTruthy();
  expect(screen.getByText('Heat')).toBeTruthy();
});

it.each([
  ['this user', t.swipe_like, 'dislike'],
  ['the partner', t.swipe_dislike, 'like'],
])('reports no match when only %s liked the film', async (_who, label, partnerVote) => {
  fakeFirestore.write('sessions/room/votes/partner', { votes: { heat: partnerVote } });
  await openRoom({ moviePool: [heat] });

  await vote(label);

  expect(screen.queryByText(t.swipe_match_title)).toBeNull();
  expect(screen.getByText(t.swipe_results_empty)).toBeTruthy();
});

it('shows the number of matches at the end of the deck', async () => {
  fakeFirestore.write('sessions/room/votes/partner', { votes: { heat: 'like', alien: 'like' } });
  await openRoom();
  expect(screen.queryByText(t.swipe_results_title)).toBeNull();

  await vote(t.swipe_like);
  await vote(t.swipe_dislike);

  expect(screen.getByText(t.swipe_results_title)).toBeTruthy();
  expect(screen.getByText(`${t.swipe_match_count}1`)).toBeTruthy();
});

it('blocks voting while the room is not active', async () => {
  await openRoom({ sessionStatus: 'waiting_for_partner' });

  await vote(t.swipe_like);

  expect(screen.getByText(t.swipe_vote_blocked)).toBeTruthy();
  expect(votesOf('me')).toBeUndefined();
  expect(screen.getByText('Heat')).toBeTruthy();
});

it('tells the user when a vote could not be saved', async () => {
  await openRoom();
  fakeFirestore.failNext('setDoc');

  await vote(t.swipe_like);

  expect(screen.getByText(t.swipe_vote_failed)).toBeTruthy();
  expect(votesOf('me')).toBeUndefined();
});
