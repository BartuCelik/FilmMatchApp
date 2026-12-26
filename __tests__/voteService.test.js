import { saveSignOfLife, saveVote, subscribeToVotes } from '../src/services/voteService';
import { Timestamp, fakeFirestore } from '../test-utils/fakeFirestore';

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

it('keeps the votes when only a sign of life is sent', async () => {
  await saveVote({ sessionId: 'room', userId: 'me', movieId: 'movie-1', vote: 'like' });
  await saveSignOfLife({ sessionId: 'room', userId: 'me' });

  expect(fakeFirestore.read('sessions/room/votes/me').votes).toEqual({ 'movie-1': 'like' });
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
  expect(onVotes).toHaveBeenLastCalledWith(
    { me: { 'movie-1': 'like' }, partner: {} },
    true,
    {
      me: expect.any(Number),
      partner: null,
    },
    { me: false, partner: false },
  );

  fakeFirestore.setOffline(true);
  expect(onVotes).toHaveBeenLastCalledWith(
    expect.anything(),
    false,
    expect.anything(),
    expect.anything(),
  );

  fakeFirestore.failListeners();
  expect(onError).toHaveBeenCalledTimes(1);
});
