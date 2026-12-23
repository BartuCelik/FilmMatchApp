import {
  AI_STALE_MS,
  SESSION_TTL_MS,
  aiGenerationStaleAt,
  createMatchSession,
  disbandSession,
  generateAiPool,
  isAiGenerationStale,
  joinMatchSession,
  setSessionSelectedMode,
  subscribeToSession,
  updateCurationResponses,
} from '../src/services/sessionService';
import { Timestamp, fakeFirestore } from '../test-utils/fakeFirestore';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('firebase/app', () => ({ initializeApp: () => ({}), getApps: () => [] }));
jest.mock('firebase/auth', () => require('../test-utils/fakeAuth'));
jest.mock('firebase/firestore', () => require('../test-utils/fakeFirestore'));

const session = (id) => fakeFirestore.read(`sessions/${id}`);

beforeEach(() => {
  fakeFirestore.reset();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('creating a room', () => {
  it('stores a waiting room with the host as its only participant', async () => {
    const { sessionId, sessionCode } = await createMatchSession('host', 'popcorn');

    expect(sessionCode).toMatch(/^\d{6}$/);
    expect(session(sessionId)).toMatchObject({
      code: sessionCode,
      hostId: 'host',
      participants: ['host'],
      sessionStatus: 'waiting_for_partner',
      aiStatus: 'idle',
      avatars: { host: 'popcorn' },
    });
  });

  it('expires the room 24 hours after it was created', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const { sessionId } = await createMatchSession('host', 'popcorn');

    expect(SESSION_TTL_MS).toBe(24 * 60 * 60 * 1000);
    expect(session(sessionId).expiresAt.toMillis()).toBe(1_000_000 + SESSION_TTL_MS);
  });

  it('picks another code when a waiting room already uses the first one', async () => {
    jest.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValue(0.5);
    const first = await createMatchSession('host-1', 'star');
    const second = await createMatchSession('host-2', 'moon');

    expect(first.sessionCode).toBe('100000');
    expect(second.sessionCode).toBe('550000');
  });

  it('gives up with an error when every generated code is taken', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    await createMatchSession('host-1', 'star');

    await expect(createMatchSession('host-2', 'moon')).rejects.toThrow();
    expect(fakeFirestore.list('sessions')).toHaveLength(1);
  });
});

describe('joining a room', () => {
  it('adds the partner and activates the room', async () => {
    const { sessionId, sessionCode } = await createMatchSession('host', 'popcorn');

    await expect(joinMatchSession('partner', sessionCode, 'moon')).resolves.toBe(sessionId);
    expect(session(sessionId)).toMatchObject({
      participants: ['host', 'partner'],
      sessionStatus: 'active',
      avatars: { host: 'popcorn', partner: 'moon' },
    });
  });

  it('rejects an unknown code', async () => {
    await expect(joinMatchSession('partner', '999999', 'moon')).rejects.toThrow();
  });

  it('rejects a third person once the room is full', async () => {
    const { sessionId, sessionCode } = await createMatchSession('host', 'popcorn');
    await joinMatchSession('partner', sessionCode, 'moon');

    await expect(joinMatchSession('stranger', sessionCode, 'star')).rejects.toThrow();
    expect(session(sessionId).participants).toEqual(['host', 'partner']);
  });

  it('rejects an expired room that has not been deleted yet', async () => {
    const { sessionId, sessionCode } = await createMatchSession('host', 'popcorn');
    fakeFirestore.update(`sessions/${sessionId}`, {
      expiresAt: Timestamp.fromMillis(Date.now() - 1),
    });

    await expect(joinMatchSession('partner', sessionCode, 'moon')).rejects.toThrow();
  });
});

describe('session updates', () => {
  it('notifies subscribers of changes and reports a deleted room as null', async () => {
    const { sessionId } = await createMatchSession('host', 'popcorn');
    const onChange = jest.fn();
    const unsubscribe = subscribeToSession(sessionId, onChange);
    await setSessionSelectedMode(sessionId, 'tv');
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ selectedMode: 'tv' }));

    fakeFirestore.remove(`sessions/${sessionId}`);
    expect(onChange).toHaveBeenLastCalledWith(null);

    unsubscribe();
    expect(fakeFirestore.listenerCount()).toBe(0);
  });

  it("saves one person's answers without touching the other's", async () => {
    const { sessionId } = await createMatchSession('host', 'popcorn');
    await updateCurationResponses(sessionId, 'host', { energy: 10 });
    await updateCurationResponses(sessionId, 'partner', { energy: 90 });

    expect(session(sessionId).curationResponses).toMatchObject({
      host: { energy: 10 },
      partner: { energy: 90 },
    });
  });

  it('marks a disbanded room as completed', async () => {
    const { sessionId } = await createMatchSession('host', 'popcorn');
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

  it.each(['error', 'failed', 'limit'])('can leave AI mode after "%s"', async (aiStatus) => {
    room({ selectedMode: 'ai', aiStatus });
    await setSessionSelectedMode('room', 'movie');

    expect(session('room').selectedMode).toBe('movie');
  });

  it('cannot leave AI mode while films are being generated', async () => {
    room({ selectedMode: 'ai', aiStatus: 'generating', aiStartedAt: Timestamp.now() });
    await setSessionSelectedMode('room', 'movie');

    expect(session('room').selectedMode).toBe('ai');
  });
});

describe('detecting a stalled AI generation', () => {
  const generating = { aiStatus: 'generating', aiStartedAt: Timestamp.fromMillis(1000) };

  it('is stalled only after the grace period', () => {
    expect(isAiGenerationStale(generating, 1000 + AI_STALE_MS)).toBe(false);
    expect(isAiGenerationStale(generating, 1001 + AI_STALE_MS)).toBe(true);
    expect(aiGenerationStaleAt(generating)).toBe(1000 + AI_STALE_MS);
  });

  it('is never stalled without a start time or outside the generating state', () => {
    expect(isAiGenerationStale({ aiStatus: 'generating' }, Infinity)).toBe(false);
    expect(isAiGenerationStale({ ...generating, aiStatus: 'ready' }, Infinity)).toBe(false);
    expect(isAiGenerationStale(null)).toBe(false);
    expect(aiGenerationStaleAt(null)).toBeNull();
  });
});

describe('generating the AI pool', () => {
  const CURATION_URL = 'https://curation.test';
  const pool = [{ id: 'movie-1', title: 'Heat' }];
  const originalUrl = process.env.EXPO_PUBLIC_CURATION_URL;
  const originalFetch = global.fetch;

  const respondWith = (status, body) => {
    global.fetch = jest.fn(async () => ({
      status,
      ok: status >= 200 && status < 300,
      json: async () => body,
    }));
  };

  const answeredSession = (overrides = {}) => {
    fakeFirestore.write('sessions/room', {
      participants: ['host', 'partner'],
      selectedMode: 'ai',
      aiStatus: 'idle',
      curationResponses: { host: { energy: 10 }, partner: { energy: 90 } },
      ...overrides,
    });
  };

  beforeEach(() => {
    process.env.EXPO_PUBLIC_CURATION_URL = CURATION_URL;
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_CURATION_URL;
    else process.env.EXPO_PUBLIC_CURATION_URL = originalUrl;
  });

  it("sends both people's answers and stores the returned films", async () => {
    answeredSession();
    respondWith(200, { moviePool: pool });
    await generateAiPool('room', 'host', 'en');

    const [url, request] = global.fetch.mock.calls[0];
    expect(url).toBe(CURATION_URL);
    expect(JSON.parse(request.body)).toEqual({
      userA: { energy: 10 },
      userB: { energy: 90 },
      locale: 'en',
    });
    expect(session('room')).toMatchObject({ aiStatus: 'ready', moviePool: pool });
  });

  it('calls the worker once when both devices start at the same time', async () => {
    answeredSession();
    respondWith(200, { moviePool: pool });
    await Promise.all([
      generateAiPool('room', 'host', 'tr'),
      generateAiPool('room', 'partner', 'tr'),
    ]);

    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('lets the partner take over a stalled generation', async () => {
    answeredSession({
      aiStatus: 'generating',
      aiGeneratorId: 'host',
      aiStartedAt: Timestamp.fromMillis(Date.now() - AI_STALE_MS - 1),
    });
    respondWith(200, { moviePool: pool });
    await generateAiPool('room', 'partner', 'tr');

    expect(session('room')).toMatchObject({ aiStatus: 'ready', aiGeneratorId: 'partner' });
  });

  it.each([
    ['films', { status: 200, ok: true, json: async () => ({ moviePool: [{ id: 'late' }] }) }],
    ['an error', { status: 500, ok: false }],
  ])('ignores %s from a device whose generation was taken over', async (_case, lateResponse) => {
    answeredSession();
    let respond;
    global.fetch = jest.fn(() => new Promise((resolve) => (respond = resolve)));
    const late = generateAiPool('room', 'host', 'tr');
    while (!respond) await Promise.resolve();
    fakeFirestore.update('sessions/room', {
      aiStatus: 'ready',
      aiGeneratorId: 'partner',
      moviePool: pool,
    });
    respond(lateResponse);
    await late;

    expect(session('room')).toMatchObject({ aiStatus: 'ready', moviePool: pool });
    expect(session('room').aiAttempts).toBeUndefined();
  });

  it('drops the late error of a run the same person has already restarted', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    answeredSession();
    const respond = [];
    global.fetch = jest.fn(() => new Promise((resolve) => respond.push(resolve)));
    const first = generateAiPool('room', 'host', 'tr');
    while (respond.length < 1) await Promise.resolve();
    now.mockReturnValue(1_000_000 + AI_STALE_MS + 1);
    const second = generateAiPool('room', 'host', 'tr');
    while (respond.length < 2) await Promise.resolve();
    respond[0]({ status: 500, ok: false });
    await first;
    respond[1]({ status: 200, ok: true, json: async () => ({ moviePool: pool }) });
    await second;

    expect(session('room')).toMatchObject({ aiStatus: 'ready', moviePool: pool });
  });

  it('does not retry once the room has moved on to another mode', async () => {
    answeredSession({ selectedMode: 'movie', aiStatus: 'error' });
    respondWith(200, { moviePool: pool });
    await generateAiPool('room', 'host', 'tr');

    expect(global.fetch).not.toHaveBeenCalled();
    expect(session('room').aiStatus).toBe('error');
  });

  it('waits until both answers have reached the server', async () => {
    answeredSession({ curationResponses: { host: { energy: 10 } } });
    respondWith(200, { moviePool: pool });
    await generateAiPool('room', 'host', 'tr');

    expect(global.fetch).not.toHaveBeenCalled();
    expect(session('room').aiStatus).toBe('idle');
    expect(session('room').aiAttempts).toBeUndefined();
  });

  it('does not regenerate a pool that is ready', async () => {
    answeredSession({ aiStatus: 'ready', moviePool: pool });
    respondWith(200, { moviePool: [] });
    await generateAiPool('room', 'host', 'tr');

    expect(global.fetch).not.toHaveBeenCalled();
    expect(session('room').moviePool).toEqual(pool);
  });

  it.each([
    ['the daily quota is used up', 429, { error: 'quota' }, 'limit'],
    ['requests are rate limited', 429, { error: 'busy' }, 'error'],
    ['the worker fails', 500, {}, 'error'],
    ['the worker returns no films', 200, { moviePool: [] }, 'error'],
  ])('reports when %s', async (_case, status, body, aiStatus) => {
    answeredSession();
    respondWith(status, body);
    await generateAiPool('room', 'host', 'tr');

    expect(session('room')).toMatchObject({ aiStatus, aiAttempts: 1 });
  });

  it('stops offering retries after the third failure', async () => {
    answeredSession();
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'));

    const statuses = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await generateAiPool('room', 'host', 'tr');
      statuses.push(session('room').aiStatus);
    }
    expect(statuses).toEqual(['error', 'error', 'failed']);
  });
});
