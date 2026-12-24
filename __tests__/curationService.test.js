import {
  AI_STALE_MS,
  aiGenerationStaleAt,
  generateAiPool,
  isAiGenerationStale,
  updateCurationResponses,
} from '../src/services/curationService';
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
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it("saves one person's answers without touching the other's", async () => {
  fakeFirestore.write('sessions/room', { participants: ['host', 'partner'] });
  await updateCurationResponses('room', 'host', { taste: 'popular' });
  await updateCurationResponses('room', 'partner', { taste: 'arthouse' });

  expect(session('room').curationResponses).toMatchObject({
    host: { taste: 'popular' },
    partner: { taste: 'arthouse' },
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
      curationResponses: { host: { taste: 'popular' }, partner: { taste: 'arthouse' } },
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
      userA: { taste: 'popular' },
      userB: { taste: 'arthouse' },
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
    answeredSession({ curationResponses: { host: { taste: 'popular' } } });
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
    ['requests are rate limited', 429, { error: 'rate_limited' }, 'error'],
    ['the worker fails', 500, {}, 'error'],
    ['the worker returns no films', 200, { moviePool: [] }, 'error'],
  ])('reports when %s', async (_case, status, body, aiStatus) => {
    answeredSession();
    respondWith(status, body);
    await generateAiPool('room', 'host', 'tr');

    expect(session('room')).toMatchObject({ aiStatus, aiAttempts: 1 });
  });

  it('gives up on a request that is not answered within a minute', async () => {
    jest.useFakeTimers();
    answeredSession();
    global.fetch = jest.fn(
      (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    generateAiPool('room', 'host', 'tr');
    await jest.advanceTimersByTimeAsync(59_000);
    expect(session('room').aiStatus).toBe('generating');

    await jest.advanceTimersByTimeAsync(1000);
    expect(session('room')).toMatchObject({ aiStatus: 'error', aiAttempts: 1 });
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
