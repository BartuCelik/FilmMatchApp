import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { GestureHandlerRootView, State } from 'react-native-gesture-handler';
import SwipeScreen from '../src/screens/SwipeScreen';
import * as voteService from '../src/services/voteService';
import { fetchDeck, fetchFilmDetails } from '../src/services/tmdbService';
import { startNextRound } from '../src/services/sessionService';
import { clearSessionParams, getSessionParams, setSessionParams } from '../src/store/sessionStore';
import { STRINGS } from '../src/i18n/strings';
import { pressInAlert } from '../test-utils/alerts';
import { signInAs } from '../test-utils/fakeAuth';
import { Timestamp, fakeFirestore } from '../test-utils/fakeFirestore';
import { setConnected } from '../test-utils/fakeNetwork';
import { press, renderScreen } from '../test-utils/renderScreen';

jest.mock('../src/services/tmdbService', () => ({
  ...jest.requireActual('../src/services/tmdbService'),
  fetchDeck: jest.fn(async () => []),
  fetchFilmDetails: jest.fn(async () => null),
}));

const navigation = {
  popToTop: jest.fn(),
  dispatch: jest.fn(),
  replace: jest.fn(),
  isFocused: jest.fn(() => true),
};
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
    hostId: 'me',
    participants: ['me', 'partner'],
    sessionStatus: 'active',
    selectedMode: 'ai',
    aiStatus: 'ready',
    moviePool: [heat, alien],
    ...room,
  });
  setSessionParams({ sessionId: 'room' });
  await renderScreen(
    <GestureHandlerRootView>
      <SwipeScreen navigation={navigation} />
    </GestureHandlerRootView>,
  );
  await layOut();
};

const vote = async (label) => {
  await fireEvent.press(screen.getByRole('button', { name: label }));
  // Long enough for the card to leave, short enough for messages to stay on screen.
  await act(async () => jest.advanceTimersByTime(500));
};

/** Drags the card of a film sideways and lets go of it without speed. */
const drag = async (id, x) => {
  await act(async () =>
    fireGestureHandler(getByGestureTestId(`card-${id}`), [
      { state: State.BEGAN, translationX: 0, translationY: 0, velocityX: 0, y: 10 },
      { state: State.ACTIVE, translationX: 0, translationY: 0, velocityX: 0 },
      { state: State.ACTIVE, translationX: x, translationY: 0, velocityX: 0 },
      { state: State.END, translationX: x, translationY: 0, velocityX: 0 },
    ]),
  );
  await act(async () => jest.advanceTimersByTime(500));
};

/** Presses a button of the match, once the ticket has come together and the buttons are shown. */
const pressInMatch = async (name) => {
  await act(async () => jest.advanceTimersByTime(1500));
  await fireEvent.press(screen.getByRole('button', { name }));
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
  setConnected(true);
  jest.clearAllMocks();
  clearSessionParams();
  signInAs('me');
});

afterEach(() => {
  jest.restoreAllMocks();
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

  await drag('heat', x);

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
  fetchFilmDetails.mockResolvedValueOnce({
    year: '1995',
    genre: 'Suç',
    minutes: 170,
    cast: ['Al Pacino'],
    providers: ['Netflix', 'MUBI', 'TV+', 'TOD', 'Disney+'],
  });
  await openRoom({
    moviePool: [
      { ...heat, tmdbId: 949, score: 8.24, source: 'userA', reason: 'For you.' },
      { ...alien, tmdbId: 348 },
    ],
  });
  expect(fetchFilmDetails).toHaveBeenCalledWith('movie', 949, 'tr');
  expect(screen.getByText('1995 · Suç · 2 sa 50 dk')).toBeTruthy();
  expect(screen.queryByText(heat.overview)).toBeNull();

  await flipCard();
  for (const text of [
    '1995 · Suç · 2 sa 50 dk · ★ 8.2',
    t.swipe_tag_mine,
    'For you.',
    heat.overview,
    'Al Pacino',
    'Netflix',
    '+3',
    t.swipe_source,
  ]) {
    expect(screen.getByText(text)).toBeTruthy();
  }

  await flipCard();
  expect(screen.queryByText(t.swipe_cast)).toBeNull();
});

it('can be swiped from its back, and the next film starts on its front', async () => {
  await openRoom();
  await flipCard();
  expect(screen.getByText(t.swipe_story)).toBeTruthy();

  await drag('heat', 200);

  expect(votesOf('me')).toEqual({ heat: 'like' });
  expect(screen.getByText('Alien')).toBeTruthy();
  expect(screen.queryByText(t.swipe_story)).toBeNull();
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

it('lists the matches at the end of the deck', async () => {
  fakeFirestore.write('sessions/room/votes/partner', { votes: { heat: 'like', alien: 'like' } });
  await openRoom();
  expect(screen.queryByText(t.swipe_results_title)).toBeNull();

  await vote(t.swipe_like);
  await pressInMatch(t.swipe_keep_swiping);
  await vote(t.swipe_dislike);

  expect(screen.getByText(t.swipe_results_title)).toBeTruthy();
  expect(screen.getByText('Heat')).toBeTruthy();
  expect(screen.queryByText('Alien')).toBeNull();

  // The partner has finished too and may still be reading the list, so the room stays.
  await fireEvent.press(screen.getByRole('button', { name: t.session_home }));
  expect(navigation.popToTop).toHaveBeenCalledTimes(1);
  expect(fakeFirestore.read('sessions/room').sessionStatus).toBe('active');
});

it('lists the matches in the order of the deck, whatever the order of the votes', async () => {
  const votes = { alien: 'like', heat: 'like' };
  fakeFirestore.write('sessions/room/votes/me', { votes });
  fakeFirestore.write('sessions/room/votes/partner', { votes });
  await openRoom();
  await pressInMatch(t.swipe_watch);

  const titles = screen.getAllByText(/^(Heat|Alien)$/).map((node) => node.props.children);
  expect(titles).toEqual(['Heat', 'Alien']);
});

const finishDeck = async (partnerVotes) => {
  fakeFirestore.write('sessions/room/votes/partner', { votes: partnerVotes });
  await openRoom({ moviePool: [heat] });
  await vote(t.swipe_dislike);
};

describe('leaving the finished list', () => {
  const goHome = () => press(t.session_home);
  const partnerLeaves = () =>
    act(async () => voteService.saveLeft({ sessionId: 'room', userId: 'partner' }));

  it('tells the partner, also when a sign of life follows', async () => {
    await finishDeck({ heat: 'like' });
    await goHome();
    // The screen is still closing.
    await act(async () => jest.advanceTimersByTime(30000));

    expect(fakeFirestore.read('sessions/room/votes/me')).toMatchObject({
      votes: { heat: 'dislike' },
      left: true,
    });
    expect(fakeFirestore.read('sessions/room').sessionStatus).toBe('active');
  });

  it('works when the partner cannot be told', async () => {
    await finishDeck({ heat: 'like' });
    fakeFirestore.failNext('setDoc');
    await goHome();

    expect(fakeFirestore.read('sessions/room/votes/me')).not.toHaveProperty('left');
    expect(navigation.popToTop).toHaveBeenCalledTimes(1);
  });

  it('is shown to this person when the partner does it, and leaves both ways open', async () => {
    await finishDeck({ heat: 'like' });
    expect(screen.queryByText(t.session_ended_title)).toBeNull();
    await partnerLeaves();

    expect(screen.getByText(t.session_ended_title)).toBeTruthy();
    expect(screen.getByRole('button', { name: t.round_new })).toBeTruthy();
    expect(screen.getByRole('button', { name: t.session_home })).toBeTruthy();
  });

  it('is shown instead of a round the partner had started', async () => {
    await finishDeck({ heat: 'like' });
    await act(async () => startNextRound('room', 'partner'));
    await partnerLeaves();

    expect(screen.getByText(t.session_ended_title)).toBeTruthy();
    expect(screen.queryByText(t.round_partner_started)).toBeNull();
  });
});

describe('another round', () => {
  it('starts in a new room, where the partner can follow', async () => {
    await finishDeck({ heat: 'like' });
    await press(t.round_new);

    const { nextSessionId } = fakeFirestore.read('sessions/room');
    expect(getSessionParams()).toMatchObject({ sessionId: nextSessionId });
    expect(navigation.replace).toHaveBeenCalledWith('ModeSelection', { nextRound: true });
    expect(navigation.dispatch).not.toHaveBeenCalled();
  });

  it('says when the partner has started one, and joins it', async () => {
    await finishDeck({ heat: 'like' });
    let sessionId;
    await act(async () => {
      ({ sessionId } = await startNextRound('room', 'partner'));
    });
    expect(screen.getByText(t.round_partner_started)).toBeTruthy();
    await press(t.round_new);

    expect(fakeFirestore.read(`sessions/${sessionId}`).participants).toEqual(['partner', 'me']);
  });

  it('is closed again when this person went home while it was starting', async () => {
    await finishDeck({ heat: 'like' });
    navigation.isFocused.mockReturnValueOnce(false);
    await press(t.round_new);

    const { nextSessionId } = fakeFirestore.read('sessions/room');
    expect(fakeFirestore.read(`sessions/${nextSessionId}`).sessionStatus).toBe('completed');
    expect(navigation.replace).not.toHaveBeenCalled();
    expect(getSessionParams()).not.toMatchObject({ sessionId: nextSessionId });
  });

  it('stays open for the partner who started it when this person went home meanwhile', async () => {
    await finishDeck({ heat: 'like' });
    let sessionId;
    await act(async () => {
      ({ sessionId } = await startNextRound('room', 'partner'));
    });
    navigation.isFocused.mockReturnValueOnce(false);
    await press(t.round_new);

    expect(fakeFirestore.read(`sessions/${sessionId}`)).toMatchObject({
      participants: ['partner'],
      sessionStatus: 'waiting_for_partner',
    });
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it('can be tried again when it could not be started', async () => {
    await finishDeck({ heat: 'like' });
    fakeFirestore.failNext('runTransaction');
    await press(t.round_new);
    expect(screen.getByText(t.round_failed)).toBeTruthy();
    expect(navigation.replace).not.toHaveBeenCalled();

    await press(t.round_new);
    expect(navigation.replace).toHaveBeenCalledTimes(1);
  });

  it('is not offered while the partner is still swiping', async () => {
    await finishDeck({});

    expect(screen.queryByRole('button', { name: t.round_new })).toBeNull();
  });
});

it('asks before going home from the list while the partner is still swiping', async () => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await openRoom({ moviePool: [heat] });
  await vote(t.swipe_like);
  await fireEvent.press(screen.getByRole('button', { name: t.session_home }));
  expect(navigation.popToTop).not.toHaveBeenCalled();

  await pressInAlert(t.room_leave);

  expect(navigation.popToTop).toHaveBeenCalledTimes(1);
  expect(fakeFirestore.read('sessions/room').sessionStatus).toBe('completed');
  expect(fakeFirestore.read('sessions/room/votes/me')).not.toHaveProperty('left');
});

it('opens the list from a match and leads back to the same film', async () => {
  fakeFirestore.write('sessions/room/votes/partner', { votes: { heat: 'like' } });
  await openRoom();
  await vote(t.swipe_like);
  await pressInMatch(t.swipe_watch);
  expect(screen.getByText(t.swipe_results_title)).toBeTruthy();

  await pressInMatch(t.swipe_keep_swiping);
  await layOut();
  await vote(t.swipe_dislike);

  expect(votesOf('me')).toEqual({ heat: 'like', alien: 'dislike' });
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
  await act(async () => failSave());
  await drag('alien', 200);

  expect(screen.getByText('Heat')).toBeTruthy();
  expect(votesOf('me')).toBeUndefined();
});

it('loads the list once for the platforms of the room, in any order', async () => {
  fetchDeck.mockResolvedValueOnce([heat]);
  await openRoom({ region: 'DE', selectedMode: 'movie', platforms: [8, 337] });
  await act(async () => fakeFirestore.update('sessions/room', { platforms: [337, 8] }));

  expect(fetchDeck.mock.calls).toEqual([
    ['movie', 'tr', 'room', { platforms: ['337', '8'], region: 'DE' }],
  ]);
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
  await pressInMatch(t.swipe_keep_swiping);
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
  expect(screen.queryByText(t.room_offline)).toBeNull();

  await act(async () => fakeFirestore.setOffline(false));
  expect(screen.queryByText(t.swipe_offline)).toBeNull();
});

describe('a partner who goes quiet', () => {
  const pass = (ms) => act(async () => jest.advanceTimersByTime(ms));
  const partnerGivesSign = (votes = {}) =>
    act(async () =>
      fakeFirestore.write('sessions/room/votes/partner', { votes, updatedAt: Timestamp.now() }),
    );

  it('is reported after three missed signs of life, until the next one', async () => {
    await openRoom();
    await pass(60000);
    await partnerGivesSign();
    await pass(59000);
    expect(screen.queryByText(t.swipe_partner_away)).toBeNull();
    await pass(1000);
    expect(screen.getByText(t.swipe_partner_away)).toBeTruthy();

    await partnerGivesSign();
    expect(screen.queryByText(t.swipe_partner_away)).toBeNull();
  });

  it('is not also said to be swiping still', async () => {
    await openRoom({ moviePool: [heat] });
    await vote(t.swipe_like);
    expect(screen.getByText(t.swipe_partner_still)).toBeTruthy();
    await pass(60000);
    expect(screen.getByText(t.swipe_partner_away)).toBeTruthy();
    expect(screen.queryByText(t.swipe_partner_still)).toBeNull();
  });

  it('is not reported when they have finished the list', async () => {
    await openRoom();
    await partnerGivesSign({ heat: 'like', alien: 'like' });
    await pass(120000);
    expect(screen.queryByText(t.swipe_partner_away)).toBeNull();
  });

  it('is reported on the list when both have finished, until they are back', async () => {
    const votes = { heat: 'like' };
    await finishDeck(votes);
    await pass(59000);
    expect(screen.queryByText(t.swipe_partner_away)).toBeNull();
    await pass(1000);
    expect(screen.getByText(t.swipe_partner_away)).toBeTruthy();

    await partnerGivesSign(votes);
    expect(screen.queryByText(t.swipe_partner_away)).toBeNull();
  });

  it('is said to have left, or to have started a round, when that is why', async () => {
    await finishDeck({ heat: 'like' });
    await act(async () => startNextRound('room', 'partner'));
    await pass(60000);
    expect(screen.getByText(t.round_partner_started)).toBeTruthy();
    await act(async () => voteService.saveLeft({ sessionId: 'room', userId: 'partner' }));
    await pass(60000);

    expect(screen.getByText(t.session_ended_title)).toBeTruthy();
    expect(screen.queryByText(t.swipe_partner_away)).toBeNull();
  });

  it('is not reported while this person follows them into the next round', async () => {
    await finishDeck({ heat: 'like' });
    await act(async () => startNextRound('room', 'partner'));
    await pass(60000);
    navigation.replace.mockClear();
    await press(t.round_new);

    // The list stays on the screen until the next one has opened.
    expect(navigation.replace).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(t.swipe_partner_away)).toBeNull();
  });

  it('is not blamed for a connection lost on this phone', async () => {
    await openRoom();
    await act(async () => fakeFirestore.setOffline(true));
    await pass(120000);
    await act(async () => fakeFirestore.setOffline(false));
    expect(screen.queryByText(t.swipe_partner_away)).toBeNull();
  });

  it('is not blamed when only this phone knows that its network is gone', async () => {
    await openRoom();
    await act(async () => setConnected(false));
    await pass(8000);
    await pass(112000);
    expect(screen.getByText(t.swipe_offline)).toBeTruthy();
    await act(async () => setConnected(true));

    expect(screen.queryByText(t.swipe_offline)).toBeNull();
    expect(screen.queryByText(t.swipe_partner_away)).toBeNull();
  });

  it('hears from this phone while it is on the screen', async () => {
    await openRoom();
    await pass(20000);
    const first = fakeFirestore.read('sessions/room/votes/me').updatedAt.toMillis();
    await pass(20000);
    const second = fakeFirestore.read('sessions/room/votes/me').updatedAt.toMillis();
    expect(second - first).toBe(20000);

    await screen.unmount();
    await pass(20000);
    expect(fakeFirestore.read('sessions/room/votes/me').updatedAt.toMillis()).toBe(second);
  });
});

it('ignores a tap on the buttons of a match before they are shown', async () => {
  fakeFirestore.write('sessions/room/votes/partner', { votes: { heat: 'like' } });
  await openRoom();
  await vote(t.swipe_like);
  await fireEvent.press(screen.getByRole('button', { name: t.swipe_watch }));
  expect(screen.getByText(t.swipe_match_title)).toBeTruthy();

  await pressInMatch(t.swipe_watch);
  expect(screen.queryByText(t.swipe_match_title)).toBeNull();
});

it('stores the expiry of the room with a vote, so both are deleted together', async () => {
  const expiresAt = Timestamp.fromMillis(5000);
  await openRoom({ expiresAt });

  await vote(t.swipe_like);

  expect(fakeFirestore.read('sessions/room/votes/me').expiresAt).toEqual(expiresAt);
});

it.each([
  ['userA', 'swipe_tag_partner'],
  ['userB', 'swipe_tag_mine'],
  ['common', 'swipe_tag_common'],
])('tells the guest whose taste a film of %s is for', async (source, tag) => {
  await openRoom({
    hostId: 'partner',
    participants: ['partner', 'me'],
    moviePool: [{ ...heat, source, reason: 'For you.' }],
  });
  await flipCard();

  expect(screen.getByText(t[tag])).toBeTruthy();
});

it('leads from a match on the last film to the finished list', async () => {
  fakeFirestore.write('sessions/room/votes/partner', { votes: { heat: 'like' } });
  await openRoom({ moviePool: [heat] });
  await vote(t.swipe_like);
  await pressInMatch(t.swipe_watch);

  expect(screen.queryByText(t.swipe_match_title)).toBeNull();
  expect(screen.getByText('Heat')).toBeTruthy();
  expect(screen.queryByRole('button', { name: t.swipe_keep_swiping })).toBeNull();
  expect(screen.getByRole('button', { name: t.session_home })).toBeTruthy();
});

it('says that the partner is still swiping, and shows a match that arrives after the deck', async () => {
  await openRoom({ moviePool: [heat] });
  await vote(t.swipe_like);
  expect(screen.getByText(t.swipe_partner_still)).toBeTruthy();

  await act(async () => {
    fakeFirestore.write('sessions/room/votes/partner', { votes: { heat: 'like' } });
  });
  expect(screen.getByText(t.swipe_match_title)).toBeTruthy();

  await pressInMatch(t.swipe_keep_swiping);
  expect(screen.getByText('Heat')).toBeTruthy();
  expect(screen.queryByText(t.swipe_partner_still)).toBeNull();
});

it('returns from the list to the last film when its vote could not be saved', async () => {
  await openRoom({ moviePool: [heat] });
  let failSave;
  jest.spyOn(voteService, 'saveVote').mockReturnValueOnce(
    new Promise((_resolve, reject) => {
      failSave = () => reject(new Error('unavailable'));
    }),
  );
  await vote(t.swipe_like);
  expect(screen.getByText(t.swipe_results_title)).toBeTruthy();

  await act(async () => failSave());
  await layOut();
  expect(screen.queryByText(t.swipe_results_title)).toBeNull();

  await vote(t.swipe_like);
  expect(votesOf('me')).toEqual({ heat: 'like' });
});
