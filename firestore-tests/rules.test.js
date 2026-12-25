// Runs the same Firestore writes the app makes against the emulator.
import { after, before, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  addDoc,
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';

const HOUR = 3600 * 1000;
let env;
const as = (uid) => env.authenticatedContext(uid).firestore();
const room = (uid) => doc(as(uid), 'sessions/room');

const newRoom = (extra = {}) => ({
  code: '123456',
  hostId: 'host',
  participants: ['host'],
  sessionStatus: 'waiting_for_partner',
  aiStatus: 'idle',
  createdAt: serverTimestamp(),
  expiresAt: Timestamp.fromMillis(Date.now() + 24 * HOUR),
  avatars: { host: 'a1' },
  region: 'TR',
  ...extra,
});
const seed = (extra) =>
  env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'sessions/room'), newRoom(extra)));
const active = (extra) =>
  seed({
    participants: ['host', 'guest'],
    sessionStatus: 'active',
    avatars: { host: 'a1', guest: 'a2' },
    ...extra,
  });
const join = (uid) =>
  updateDoc(room(uid), {
    participants: arrayUnion(uid),
    sessionStatus: 'active',
    [`avatars.${uid}`]: 'a2',
  });

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-filmmatch',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
beforeEach(() => env.clearFirestore());
after(() => env.cleanup());

test('host creates a room, only for themselves', async () => {
  await assertSucceeds(addDoc(collection(as('host'), 'sessions'), newRoom()));
  await assertFails(addDoc(collection(as('other'), 'sessions'), newRoom()));
  const { expiresAt, ...withoutExpiry } = newRoom();
  await assertFails(addDoc(collection(as('host'), 'sessions'), withoutExpiry));
  await assertFails(
    addDoc(collection(env.unauthenticatedContext().firestore(), 'sessions'), newRoom()),
  );
});

test('guest finds a waiting room by code and joins', async () => {
  await seed();
  const byCode = query(
    collection(as('guest'), 'sessions'),
    where('code', '==', '123456'),
    where('sessionStatus', '==', 'waiting_for_partner'),
  );
  await assertSucceeds(getDocs(byCode));
  await assertSucceeds(join('guest'));
  await assertSucceeds(getDoc(room('guest')));
  await assertFails(join('third'));
});

test('joining is refused when expired or when it changes anything else', async () => {
  await seed({ expiresAt: Timestamp.fromMillis(Date.now() - HOUR) });
  await assertFails(join('guest'));
  await seed();
  await assertFails(join('host'));
  await assertFails(
    updateDoc(room('guest'), {
      participants: arrayUnion('guest'),
      sessionStatus: 'active',
      hostId: 'guest',
    }),
  );
  await assertFails(
    updateDoc(room('guest'), {
      participants: arrayUnion('guest'),
      sessionStatus: 'active',
      'avatars.host': 'x',
    }),
  );
});

test('outsiders cannot read, list or change an active room', async () => {
  await active();
  await assertFails(getDoc(room('other')));
  await assertFails(getDocs(collection(as('other'), 'sessions')));
  await assertFails(updateDoc(room('other'), { selectedMode: 'tv' }));
});

for (const uid of ['host', 'guest']) {
  test(`${uid} can run the whole curation flow`, async () => {
    await active();
    const ref = room(uid);
    await assertSucceeds(updateDoc(room(uid), { selectedMode: 'ai' }));
    await assertSucceeds(
      updateDoc(room(uid), {
        [`curationResponses.${uid}`]: { taste: 'mixed', submittedAt: serverTimestamp() },
      }),
    );
    await assertSucceeds(
      runTransaction(ref.firestore, async (tx) => {
        await tx.get(ref);
        tx.update(ref, {
          aiStatus: 'generating',
          aiStartedAt: serverTimestamp(),
          aiGeneratorId: uid,
        });
      }),
    );
    await assertSucceeds(updateDoc(room(uid), { aiAttempts: 1, aiStatus: 'error' }));
    await assertSucceeds(
      updateDoc(room(uid), {
        moviePool: [{ id: 'movie-1' }],
        aiStatus: 'ready',
        aiMoviePoolGeneratedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(updateDoc(room(uid), { isDisbanded: true, sessionStatus: 'completed' }));
    await assertFails(updateDoc(room(uid), { sessionStatus: 'active' }));
  });
}

test("a participant cannot write the partner's entries or fixed fields", async () => {
  await active({ curationResponses: { host: { taste: 'popular' } } });
  await assertFails(updateDoc(room('guest'), { 'curationResponses.host': { taste: 'arthouse' } }));
  await assertFails(updateDoc(room('guest'), { 'avatars.host': 'x' }));
  await assertFails(updateDoc(room('guest'), { aiGeneratorId: 'host' }));
  for (const change of [
    { hostId: 'guest' },
    { code: '000000' },
    { participants: ['guest'] },
    { expiresAt: Timestamp.fromMillis(Date.now() + 999 * HOUR) },
  ]) {
    await assertFails(updateDoc(room('guest'), change));
  }
});

test('deleting my data: own answers and votes, also in rooms that have ended', async () => {
  const deleteMine = (uid, answersOf = uid) => {
    const db = as(uid);
    const ref = doc(db, 'sessions/room');
    return runTransaction(db, async (tx) => {
      await tx.get(ref);
      tx.update(ref, {
        [`curationResponses.${answersOf}`]: deleteField(),
        [`avatars.${answersOf}`]: deleteField(),
        moviePool: deleteField(),
        aiStatus: 'idle',
        isDisbanded: true,
        sessionStatus: 'completed',
      });
      tx.delete(doc(ref, 'votes', answersOf));
    });
  };
  await active({
    curationResponses: { host: { taste: 'x' }, guest: { taste: 'y' } },
    moviePool: [],
  });
  await setDoc(doc(as('host'), 'sessions/room/votes/host'), { votes: { 'movie-1': 'like' } });
  await assertFails(deleteMine('host', 'guest'));
  await assertFails(deleteMine('other'));
  await assertSucceeds(deleteMine('host'));
  await assertSucceeds(deleteMine('guest'));

  // A room of another mode has no answers, and one nobody joined has no votes.
  await seed();
  await assertSucceeds(deleteMine('host'));
});

test('votes: own vote only, readable by both participants', async () => {
  await active();
  const vote = (as_, of) => doc(as(as_), `sessions/room/votes/${of}`);
  await assertSucceeds(
    setDoc(vote('guest', 'guest'), { votes: { 'movie-1': 'like' } }, { merge: true }),
  );
  // Leaving the finished list; the partner may have ended the room by then.
  await updateDoc(room('host'), { isDisbanded: true, sessionStatus: 'completed' });
  await assertSucceeds(setDoc(vote('guest', 'guest'), { left: true }, { merge: true }));
  await assertSucceeds(getDocs(collection(as('host'), 'sessions/room/votes')));
  await assertFails(setDoc(vote('guest', 'host'), { votes: {} }));
  await assertFails(getDocs(collection(as('other'), 'sessions/room/votes')));
});

test('listening to a room survives its deletion by TTL', async () => {
  await active();
  await assertSucceeds(
    new Promise((resolve, reject) => {
      const stop = onSnapshot(
        room('guest'),
        (snap) => {
          if (snap.exists()) {
            env
              .withSecurityRulesDisabled((c) => c.firestore().doc('sessions/room').delete())
              .catch(reject);
          } else {
            stop();
            resolve();
          }
        },
        reject,
      );
    }),
  );
});

test('either participant links the room of the next round', async () => {
  await active();
  await assertSucceeds(updateDoc(room('guest'), { nextSessionId: 'next' }));
  await assertFails(updateDoc(room('other'), { nextSessionId: 'mine' }));
  await assertFails(updateDoc(room('host'), { nextSessionId: 1 }));
});

test('either participant edits the shared platforms, as a short list', async () => {
  await active();
  await assertSucceeds(updateDoc(room('host'), { platforms: arrayUnion(8) }));
  await assertSucceeds(updateDoc(room('guest'), { platforms: arrayUnion(337) }));
  await assertFails(updateDoc(room('other'), { platforms: [] }));
  await assertFails(updateDoc(room('host'), { platforms: 'netflix' }));
  await assertFails(
    updateDoc(room('host'), { platforms: Array.from({ length: 21 }, (_, i) => i) }),
  );
});
