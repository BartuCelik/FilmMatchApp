import { getLocales } from 'expo-localization';
import {
  SESSION_TTL_MS,
  createMatchSession,
  disbandSession,
  joinMatchSession,
  leaveAiMode,
  setSessionSelectedMode,
  startNextRound,
  subscribeToSession,
} from '../src/services/sessionService';
import { pageForRoom } from '../src/services/tmdbService';
import { Timestamp, fakeFirestore } from '../test-utils/fakeFirestore';

const session = (id) => fakeFirestore.read(`sessions/${id}`);

beforeEach(() => {
  fakeFirestore.reset();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('creating a room', () => {
  it('stores a waiting room with the host as its only participant', async () => {
    const { sessionId, sessionCode } = await createMatchSession('host');

    expect(sessionCode).toMatch(/^\d{6}$/);
    expect(session(sessionId)).toMatchObject({
      code: sessionCode,
      hostId: 'host',
      participants: ['host'],
      sessionStatus: 'waiting_for_partner',
      aiStatus: 'idle',
      avatars: { host: 'film' },
    });
  });

  it("remembers the country of the host's phone for the shared list", async () => {
    getLocales.mockReturnValueOnce([{ languageCode: 'en', regionCode: 'DE' }]);
    const { sessionId } = await createMatchSession('host');

    expect(session(sessionId).region).toBe('DE');
  });

  it('expires the room 24 hours after it was created', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const { sessionId } = await createMatchSession('host');

    expect(SESSION_TTL_MS).toBe(24 * 60 * 60 * 1000);
    expect(session(sessionId).expiresAt.toMillis()).toBe(1_000_000 + SESSION_TTL_MS);
  });

  it('picks another code when a waiting room already uses the first one', async () => {
    jest.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValue(0.5);
    const first = await createMatchSession('host-1');
    const second = await createMatchSession('host-2');

    expect(first.sessionCode).toBe('100000');
    expect(second.sessionCode).toBe('550000');
  });

  it('gives up with an error when every generated code is taken', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    await createMatchSession('host-1');

    await expect(createMatchSession('host-2')).rejects.toMatchObject({
      code: 'home_create_error',
    });
    expect(fakeFirestore.list('sessions')).toHaveLength(1);
  });
});

describe('joining a room', () => {
  it('adds the partner and activates the room', async () => {
    const { sessionId, sessionCode } = await createMatchSession('host');

    await expect(joinMatchSession('partner', sessionCode)).resolves.toBe(sessionId);
    expect(session(sessionId)).toMatchObject({
      participants: ['host', 'partner'],
      sessionStatus: 'active',
      avatars: { host: 'film', partner: 'film' },
    });
  });

  it('rejects an unknown code', async () => {
    await expect(joinMatchSession('partner', '999999')).rejects.toMatchObject({
      code: 'join_not_found',
    });
  });

  it('rejects a third person once the room is full', async () => {
    const { sessionId, sessionCode } = await createMatchSession('host');
    await joinMatchSession('partner', sessionCode);

    await expect(joinMatchSession('stranger', sessionCode)).rejects.toMatchObject({
      code: 'join_not_found',
    });
    expect(session(sessionId).participants).toEqual(['host', 'partner']);
  });

  it('rejects an expired room that has not been deleted yet', async () => {
    const { sessionId, sessionCode } = await createMatchSession('host');
    fakeFirestore.update(`sessions/${sessionId}`, {
      expiresAt: Timestamp.fromMillis(Date.now() - 1),
    });

    await expect(joinMatchSession('partner', sessionCode)).rejects.toMatchObject({
      code: 'join_not_found',
    });
  });
});

describe('session updates', () => {
  it('notifies subscribers of changes and reports a deleted room as null', async () => {
    const { sessionId } = await createMatchSession('host');
    const onChange = jest.fn();
    const unsubscribe = subscribeToSession(sessionId, onChange);
    await setSessionSelectedMode(sessionId, 'tv');
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ selectedMode: 'tv' }),
      true,
    );

    fakeFirestore.remove(`sessions/${sessionId}`);
    expect(onChange).toHaveBeenLastCalledWith(null, true);

    unsubscribe();
    expect(fakeFirestore.listenerCount()).toBe(0);
  });

  it('does not report a room as deleted while it is only missing from the cache', async () => {
    fakeFirestore.setOffline(true);
    const onChange = jest.fn();
    subscribeToSession('room', onChange);
    await Promise.resolve();
    expect(onChange).not.toHaveBeenCalled();

    fakeFirestore.setOffline(false);
    fakeFirestore.write('sessions/room', { code: '123456' });
    expect(onChange.mock.calls).toEqual([
      [null, true],
      [{ code: '123456' }, true],
    ]);
  });

  it('marks a disbanded room as completed', async () => {
    const { sessionId } = await createMatchSession('host');
    await disbandSession(sessionId);

    expect(session(sessionId)).toMatchObject({ isDisbanded: true, sessionStatus: 'completed' });
  });
});

describe('choosing a mode', () => {
  const room = (fields) =>
    fakeFirestore.write('sessions/room', { participants: ['host', 'partner'], ...fields });

  it('keeps the first choice when both people choose at once', async () => {
    room({ aiStatus: 'idle' });
    await Promise.all([
      setSessionSelectedMode('room', 'ai'),
      setSessionSelectedMode('room', 'movie'),
    ]);

    expect(session('room').selectedMode).toBe('ai');
  });

  it.each(['idle', 'error', 'failed', 'limit'])('can leave AI mode when "%s"', async (aiStatus) => {
    room({ selectedMode: 'ai', aiStatus });
    await leaveAiMode('room', 'movie');

    expect(session('room').selectedMode).toBe('movie');
  });

  it('does not change a mode that was chosen after AI mode was left', async () => {
    room({ selectedMode: 'tv', aiStatus: 'idle' });
    await leaveAiMode('room', 'movie');

    expect(session('room').selectedMode).toBe('tv');
  });

  it('cannot leave AI mode while films are being generated', async () => {
    room({ selectedMode: 'ai', aiStatus: 'generating', aiStartedAt: Timestamp.now() });
    await leaveAiMode('room', 'movie');

    expect(session('room').selectedMode).toBe('ai');
  });
});

describe('another round', () => {
  beforeEach(() =>
    fakeFirestore.write('sessions/room', {
      participants: ['host', 'partner'],
      sessionStatus: 'active',
      selectedMode: 'movie',
    }),
  );
  const rooms = () => fakeFirestore.list('sessions').filter(({ id }) => id !== 'room');

  it('brings both people to one new empty room, even when they press at once', async () => {
    const [first, second] = await Promise.all([
      startNextRound('room', 'partner'),
      startNextRound('room', 'host'),
    ]);

    expect(first.sessionId).toBe(second.sessionId);
    expect(rooms()).toHaveLength(1);
    expect(rooms()[0]).toMatchObject({
      participants: ['partner', 'host'],
      sessionStatus: 'active',
    });
    expect(rooms()[0]).not.toHaveProperty('selectedMode');
    expect(first.code).toBe(rooms()[0].code);
  });

  it('gets other popular films than the round before', async () => {
    for (let i = 0; i < 10; i += 1) {
      fakeFirestore.update('sessions/room', { nextSessionId: null });
      const { sessionId } = await startNextRound('room', 'host');
      expect(pageForRoom(sessionId)).not.toBe(pageForRoom('room'));
    }
  });

  it('creates a room when the partner has already left theirs', async () => {
    await startNextRound('room', 'partner');
    fakeFirestore.failNext('updateDoc', Object.assign(new Error(), { code: 'permission-denied' }));
    const { sessionId, code } = await startNextRound('room', 'host');

    expect(session('room').nextSessionId).toBe(sessionId);
    expect(session(sessionId)).toMatchObject({ code, participants: ['host'] });
  });

  it('fails without a connection instead of waiting', async () => {
    fakeFirestore.setOffline(true);

    await expect(startNextRound('room', 'host')).rejects.toThrow('unavailable');
    expect(rooms()).toHaveLength(0);
  });
});
