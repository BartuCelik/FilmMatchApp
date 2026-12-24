import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppPreferencesProvider } from '../src/context/AppPreferencesContext';
import SwipeScreen from '../src/screens/SwipeScreen';
import * as voteService from '../src/services/voteService';
import { fetchCast, fetchDeck, fetchWatchProviders } from '../src/services/tmdbService';
import { clearSessionParams, setSessionParams } from '../src/store/sessionStore';
import { STRINGS } from '../src/i18n/strings';
import { signInAs } from '../test-utils/fakeAuth';
import { fakeFirestore } from '../test-utils/fakeFirestore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('firebase/app', () => ({ initializeApp: () => ({}), getApps: () => [] }));
jest.mock('firebase/auth', () => require('../test-utils/fakeAuth'));
jest.mock('firebase/firestore', () => require('../test-utils/fakeFirestore'));
jest.mock('../src/services/tmdbService', () => ({
  fetchDeck: jest.fn(async () => []),
  fetchWatchProviders: jest.fn(async () => []),
  fetchCast: jest.fn(async () => []),
}));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const navigation = { goBack: jest.fn(), dispatch: jest.fn() };
const t = STRINGS.tr;
const heat = { id: 'heat', title: 'Heat', overview: 'A heist.' };
const alien = { id: 'alien', title: 'Alien', overview: 'A ship.' };

// The deck is drawn once its area has been measured.
const layOut = async () => {
  const measured = screen.container.queryAll((node) => Boolean(node.props.onLayout));
  for (const node of measured) {
    await fireEvent(node, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 354, height: 600 } },
    });
  }
};

const openRoom = async (room) => {
  fakeFirestore.write('sessions/room', {
    participants: ['me', 'partner'],
    sessionStatus: 'active',
    selectedMode: 'ai',
    aiStatus: 'ready',
    moviePool: [heat, alien],
    ...room,
  });
  setSessionParams({ sessionId: 'room' });
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppPreferencesProvider>
        <SwipeScreen navigation={navigation} />
      </AppPreferencesProvider>
    </SafeAreaProvider>,
  );
  await act(async () => {});
  await layOut();
};

const vote = async (label) => {
  await fireEvent.press(screen.getByRole('button', { name: label }));
  // Long enough for the card to leave, short enough for messages to stay on screen.
  await act(async () => jest.advanceTimersByTime(500));
};

/**
 * Finger events as React Native's PanResponder expects them; `time` only has to increase.
 * The handler is called directly because fireEvent ignores views that only respond to moves.
 */
const touch = async (title, phase, x, time) => {
  let card = screen.getByText(title);
  // Pressable answers touches too; only the card's PanResponder has the capture handler.
  while (!card.props.onMoveShouldSetResponderCapture) card = card.parent;
  await act(async () =>
    card.props[`onResponder${phase}`]({
      nativeEvent: { touches: [] },
      touchHistory: {
        numberActiveTouches: 1,
        indexOfSingleActiveTouch: 0,
        mostRecentTimeStamp: time,
        touchBank: [
          {
            touchActive: true,
            currentTimeStamp: time,
            currentPageX: x,
            currentPageY: 0,
            previousPageX: 0,
            previousPageY: 0,
          },
        ],
      },
    }),
  );
};

/** Would the card take over a finger that moved this far, or leave it to a tap or a scroll? */
const claimsDrag = (title, dx, dy) => {
  let card = screen.getByText(title);
  while (!card.props.onMoveShouldSetResponderCapture) card = card.parent;
  const event = {
    nativeEvent: { touches: [{}] },
    touchHistory: {
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: 2,
      touchBank: [
        {
          touchActive: true,
          currentTimeStamp: 2,
          currentPageX: dx,
          currentPageY: dy,
          previousPageX: 0,
          previousPageY: 0,
        },
      ],
    },
  };
  card.props.onStartShouldSetResponderCapture(event);
  card.props.onMoveShouldSetResponderCapture(event);
  return card.props.onMoveShouldSetResponder(event);
};

/** Taps the card and waits until it has turned over. */
const flipCard = async () => {
  await fireEvent.press(screen.getByText('Heat'));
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

it.each([
  ['far to the right likes it', 200, { heat: 'like' }, 'Alien'],
  ['far to the left passes on it', -200, { heat: 'dislike' }, 'Alien'],
  ['a little keeps it', 60, undefined, 'Heat'],
])('dragging the film %s', async (_what, x, votes, shown) => {
  await openRoom();

  await touch('Heat', 'Grant', 0, 1);
  await touch('Heat', 'Move', x, 2);
  await touch('Heat', 'Release', x, 3);
  await act(async () => jest.advanceTimersByTime(500));

  expect(votesOf('me')).toEqual(votes);
  expect(screen.getByText(shown)).toBeTruthy();
});

it('keeps earlier votes when the next film is voted on', async () => {
  await openRoom();

  await vote(t.swipe_like);
  await vote(t.swipe_dislike);

  expect(votesOf('me')).toEqual({ heat: 'like', alien: 'dislike' });
});

it('ignores a second tap that arrives before the next film is shown', async () => {
  await openRoom();
  const like = screen.getByRole('button', { name: t.swipe_like });
  const pass = screen.getByRole('button', { name: t.swipe_dislike });

  await act(async () => {
    like.props.onClick({ stopPropagation() {} });
    jest.advanceTimersByTime(300);
    pass.props.onClick({ stopPropagation() {} });
    jest.advanceTimersByTime(300);
  });

  expect(votesOf('me')).toEqual({ heat: 'like' });
  expect(screen.getByText('Alien')).toBeTruthy();
});

it('turns the card over for the story, cast and platforms, and back again', async () => {
  fetchCast.mockResolvedValueOnce(['Al Pacino', 'Robert De Niro']);
  fetchWatchProviders.mockResolvedValueOnce([{ id: 8, name: 'Netflix', logo: 'n.png' }]);
  await openRoom({ moviePool: [{ ...heat, reason: 'For both of you.', tmdbId: 949 }, alien] });
  expect(screen.queryByText(heat.overview)).toBeNull();

  await flipCard();
  expect(fetchCast).toHaveBeenCalledWith('movie', 949);
  for (const text of [heat.overview, 'Al Pacino, Robert De Niro', 'Netflix', 'JustWatch']) {
    expect(screen.getByText(text)).toBeTruthy();
  }

  await flipCard();
  expect(screen.queryByText(t.swipe_cast)).toBeNull();
});

it('leaves scrolling and tapping on the back alone, and takes over sideways drags', async () => {
  await openRoom();
  await flipCard();

  expect(claimsDrag('Heat', 5, 60)).toBe(false);
  expect(claimsDrag('Heat', 3, 0)).toBe(false);
  expect(claimsDrag('Heat', -40, 10)).toBe(true);
});

it('can be swiped from its back, and the next film starts on its front', async () => {
  fetchCast.mockResolvedValue(['Al Pacino']);
  await openRoom();
  await flipCard();
  expect(screen.getByText(t.swipe_cast)).toBeTruthy();

  await touch('Heat', 'Grant', 0, 1);
  await touch('Heat', 'Move', 200, 2);
  await touch('Heat', 'Release', 200, 3);
  await act(async () => jest.advanceTimersByTime(500));

  expect(votesOf('me')).toEqual({ heat: 'like' });
  expect(screen.getByText('Alien')).toBeTruthy();
  expect(screen.queryByText(t.swipe_cast)).toBeNull();
});

it('shows a match that arrives while the card is turned over', async () => {
  await openRoom();
  await vote(t.swipe_like);
  await fireEvent.press(screen.getByText('Alien'));
  await act(async () => jest.advanceTimersByTime(500));

  await act(async () => {
    fakeFirestore.write('sessions/room/votes/partner', { votes: { heat: 'like' } });
  });

  // iOS cannot open a second Modal over the first, so the match must not be one.
  let node = screen.getByText(t.swipe_match_title);
  while (node) {
    expect(node.type).not.toMatch(/Modal/);
    node = node.parent;
  }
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
  await fireEvent.press(screen.getByRole('button', { name: t.swipe_keep_swiping }));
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

it('returns to the film when its vote could not be saved, so it can be voted on again', async () => {
  await openRoom();
  fakeFirestore.failNext('setDoc');

  await vote(t.swipe_like);

  expect(screen.getByText(t.swipe_vote_failed)).toBeTruthy();
  expect(votesOf('me')).toBeUndefined();
  expect(screen.getByText('Heat')).toBeTruthy();

  await vote(t.swipe_like);

  expect(votesOf('me')).toEqual({ heat: 'like' });
  expect(screen.getByText('Alien')).toBeTruthy();
});

it.each([
  ['has already voted on the next film', 500],
  ['is just swiping the next film', 100],
])('does not go back after a failed vote when the user %s', async (_when, elapsed) => {
  const dune = { id: 'dune', title: 'Dune', overview: 'A desert.' };
  await openRoom({ moviePool: [heat, alien, dune] });
  let failSave;
  jest.spyOn(voteService, 'saveVote').mockReturnValueOnce(
    new Promise((_resolve, reject) => {
      failSave = () => reject(new Error('unavailable'));
    }),
  );

  await vote(t.swipe_like);
  await fireEvent.press(screen.getByRole('button', { name: t.swipe_dislike }));
  await act(async () => jest.advanceTimersByTime(elapsed));
  await act(async () => failSave());
  expect(screen.getByText(t.swipe_vote_failed)).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(500));

  expect(screen.getByText('Dune')).toBeTruthy();
  expect(votesOf('me')).toEqual({ alien: 'dislike' });
});

it('does not count a drag of the next film for the film a failed vote returns to', async () => {
  await openRoom();
  let failSave;
  jest.spyOn(voteService, 'saveVote').mockReturnValueOnce(
    new Promise((_resolve, reject) => {
      failSave = () => reject(new Error('unavailable'));
    }),
  );
  await vote(t.swipe_like);

  await touch('Alien', 'Grant', 0, 1);
  await touch('Alien', 'Move', 200, 2);
  await act(async () => failSave());
  await touch('Heat', 'Release', 200, 3);
  await act(async () => jest.advanceTimersByTime(500));

  expect(screen.getByText('Heat')).toBeTruthy();
  expect(votesOf('me')).toBeUndefined();
});

it('loads the list once for the platforms of the room, in any order', async () => {
  fetchDeck.mockResolvedValue([heat]);
  await openRoom({ selectedMode: 'movie', platforms: [8, 337] });
  await act(async () => fakeFirestore.update('sessions/room', { platforms: [337, 8] }));

  expect(fetchDeck.mock.calls).toEqual([['movie', 'tr', 'room', ['337', '8']]]);
});

it('offers to load the films again when they could not be loaded', async () => {
  fetchDeck.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([heat]);
  await openRoom({ selectedMode: 'movie' });
  expect(screen.getByText(t.content_load_failed)).toBeTruthy();
  expect(screen.queryByText(t.swipe_empty)).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: t.common_retry }));
  await act(async () => {});
  await layOut();

  expect(screen.getByText('Heat')).toBeTruthy();
  expect(screen.queryByText(t.content_load_failed)).toBeNull();
});

it('shows a placeholder for a film without a poster, on the card and in the results', async () => {
  fakeFirestore.write('sessions/room/votes/partner', { votes: { heat: 'like' } });
  await openRoom({ moviePool: [{ ...heat, image: null }] });
  expect(screen.getByRole('image', { name: 'Heat' })).toBeTruthy();

  await vote(t.swipe_like);
  expect(screen.getByText(t.swipe_match_title)).toBeTruthy();
  expect(screen.getByRole('image', { name: 'Heat' })).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: t.swipe_keep_swiping }));
  expect(screen.getByText(t.swipe_results_title)).toBeTruthy();
  expect(screen.getByRole('image', { name: 'Heat' })).toBeTruthy();
});

it('keeps one votes subscription when the room changes, so old matches do not return', async () => {
  const subscribe = jest.spyOn(voteService, 'subscribeToVotes');
  await openRoom();
  await act(async () => fakeFirestore.setOffline(true));
  await act(async () => fakeFirestore.setOffline(false));

  expect(subscribe).toHaveBeenCalledTimes(1);
});

it('says that the connection is lost until it is back', async () => {
  await openRoom();
  await act(async () => fakeFirestore.setOffline(true));
  expect(screen.queryByText(t.swipe_offline)).toBeNull();
  await act(async () => jest.advanceTimersByTime(8000));
  expect(screen.getByText(t.swipe_offline)).toBeTruthy();

  await act(async () => fakeFirestore.setOffline(false));
  expect(screen.queryByText(t.swipe_offline)).toBeNull();
});
