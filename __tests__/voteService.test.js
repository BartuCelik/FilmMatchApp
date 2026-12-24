import { saveVote, subscribeToVotes } from '../src/services/voteService';
import { Timestamp, fakeFirestore } from '../test-utils/fakeFirestore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('firebase/app', () => ({ initializeApp: () => ({}), getApps: () => [] }));
jest.mock('firebase/auth', () => require('../test-utils/fakeAuth'));
jest.mock('firebase/firestore', () => require('../test-utils/fakeFirestore'));

beforeEach(() => {
  fakeFirestore.reset();
});

it('adds a vote without losing the earlier ones', async () => {
  const expiresAt = Timestamp.fromMillis(1000);
  const vote = { sessionId: 'room', userId: 'me', expiresAt };
  await saveVote({ ...vote, movieId: 'movie-1', vote: 'like' });
  await saveVote({ ...vote, movieId: 'movie-2', vote: 'dislike' });

  expect(fakeFirestore.read('sessions/room/votes/me')).toEqual({
    votes: { 'movie-1': 'like', 'movie-2': 'dislike' },
    updatedAt: expect.any(Timestamp),
    expiresAt,
  });
});

it('saves a vote in a room without an expiry', async () => {
  await saveVote({ sessionId: 'room', userId: 'me', movieId: 'movie-1', vote: 'like' });

  expect(fakeFirestore.read('sessions/room/votes/me')).not.toHaveProperty('expiresAt');
});

it("reports everyone's votes by user and passes on a lost subscription", async () => {
  fakeFirestore.write('sessions/room/votes/partner', {});
  const onVotes = jest.fn();
  const onError = jest.fn();
  subscribeToVotes('room', onVotes, onError);
  await saveVote({ sessionId: 'room', userId: 'me', movieId: 'movie-1', vote: 'like' });
  expect(onVotes).toHaveBeenLastCalledWith({ me: { 'movie-1': 'like' }, partner: {} }, true);

  fakeFirestore.setOffline(true);
  expect(onVotes).toHaveBeenLastCalledWith(expect.anything(), false);

  fakeFirestore.failListeners();
  expect(onError).toHaveBeenCalledTimes(1);
});
