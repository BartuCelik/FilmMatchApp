import { db } from './firebaseConfig';
import {
  collection,
  addDoc,
  doc,
  onSnapshot,
  updateDoc,
  arrayUnion,
  serverTimestamp,
  query,
  where,
  getDocs,
  runTransaction,
  Timestamp,
} from 'firebase/firestore';

/** Oda ömrü: bu süreden sonra koduyla katılınamaz ve Firestore TTL ile silinir (#25). */
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;

const randomCode = () => Math.floor(100000 + Math.random() * 900000).toString();

const isExpired = (data, now = Date.now()) => {
  const ms = typeof data?.expiresAt?.toMillis === 'function' ? data.expiresAt.toMillis() : null;
  return ms != null && ms <= now;
};

const findWaitingSessions = async (code) => {
  const q = query(
    collection(db, 'sessions'),
    where('code', '==', code),
    where('sessionStatus', '==', 'waiting_for_partner'),
  );
  const snap = await getDocs(q);
  return snap.docs.filter((d) => !isExpired(d.data()));
};

/** Şu an bekleyen başka bir odada kullanılmayan bir kod üret. */
const generateUniqueCode = async () => {
  for (let i = 0; i < MAX_CODE_ATTEMPTS; i += 1) {
    const code = randomCode();
    if ((await findWaitingSessions(code)).length === 0) return code;
  }
  throw new Error('Oda kodu üretilemedi, tekrar deneyin.');
};

// 1. Yeni bir 6 haneli oda oluştur
export const createMatchSession = async (hostId, avatarId) => {
  const sessionCode = await generateUniqueCode();

  const sessionData = {
    code: sessionCode,
    hostId: hostId,
    participants: [hostId],
    sessionStatus: 'waiting_for_partner',
    aiStatus: 'idle',
    createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + SESSION_TTL_MS),
    swipes: {}, // { userId: { movieId: 'like' | 'dislike' } }
    matches: [],
    avatars: { [hostId]: avatarId },
  };

  const docRef = await addDoc(collection(db, 'sessions'), sessionData);
  return { sessionId: docRef.id, sessionCode };
};

// 2. Kodu girerek odaya katıl
export const joinMatchSession = async (userId, inputCode, avatarId) => {
  // Süresi dolmuş odalar TTL silene kadar görünebilir; onları atla.
  const [sessionDoc] = await findWaitingSessions(inputCode);

  if (sessionDoc) {
    await updateDoc(doc(db, 'sessions', sessionDoc.id), {
      participants: arrayUnion(userId),
      sessionStatus: 'active', // İkinci kişi geldiğinde süreç başlar
      [`avatars.${userId}`]: avatarId,
    });
    return sessionDoc.id;
  }
  throw new Error('Oda bulunamadı veya dolmuş.');
};

// 3. Gerçek zamanlı dinleyici (Real-time Match Tracker)
export const subscribeToSession = (sessionId, callback) => {
  return onSnapshot(doc(db, 'sessions', sessionId), (docSnap) => {
    callback(docSnap.exists() ? docSnap.data() : null);
  });
};

/**
 * The first choice wins, so both phones always end up in the same mode.
 * AI mode can only be left once its generation has stopped (#20).
 */
export const setSessionSelectedMode = (sessionId, selectedMode) => {
  const ref = doc(db, 'sessions', sessionId);
  return runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data) throw new Error('Session not found');
    const canLeaveAi = data.selectedMode === 'ai' && isAiGenerationStopped(data);
    if (data.selectedMode && !canLeaveAi) return;
    tx.update(ref, { selectedMode });
  });
};

/** Tek yazıda kullanıcıya özel kürasyon cevapları (wizard son adımı). */
export const updateCurationResponses = async (sessionId, userId, curationPayload) => {
  await updateDoc(doc(db, 'sessions', sessionId), {
    [`curationResponses.${userId}`]: {
      ...curationPayload,
      submittedAt: serverTimestamp(),
    },
  });
};

const MAX_AI_ATTEMPTS = 3;
/** İstek zaman aşımı 60 sn; bunun üstünde 'generating' kalan oda takılmış sayılır (#14). */
export const AI_STALE_MS = 90000;

const toMillis = (ts) => (typeof ts?.toMillis === 'function' ? ts.toMillis() : null);

/**
 * 'generating' durumundaki oda, üreten cihaz ekrandan çıktığı için takıldı mı?
 * aiStartedAt yoksa (eski odalar ya da yazım henüz sunucuya ulaşmadı) takılmış sayılmaz.
 */
export const isAiGenerationStale = (session, now = Date.now()) => {
  if (session?.aiStatus !== 'generating') return false;
  const started = toMillis(session.aiStartedAt);
  return started != null && now - started > AI_STALE_MS;
};

/** Generation ended without films, or the generating device disappeared. */
export const isAiGenerationStopped = (session) =>
  ['error', 'failed', 'limit'].includes(session?.aiStatus) || isAiGenerationStale(session);

/** Takılmış üretimin ne zaman 'takıldı' sayılacağı (ms, epoch). Bilinmiyorsa null. */
export const aiGenerationStaleAt = (session) => {
  const started = toMillis(session?.aiStartedAt);
  return started == null ? null : started + AI_STALE_MS;
};

/**
 * Üretimi bu cihaz adına üstlen. Başka bir cihaz şu an üretiyorsa (taze 'generating') false döner.
 * İki cihaz aynı anda "Tekrar dene"ye basarsa yalnızca biri kazanır.
 */
const claimAiGeneration = async (ref, userId) =>
  runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.data();
    if (!data || data.aiStatus === 'ready' || data.selectedMode !== 'ai') return null;
    if (data.aiStatus === 'generating' && !isAiGenerationStale(data)) return null;
    // Without both answers the Worker replies 400 and an attempt is wasted.
    if (!data.participants.every((uid) => data.curationResponses?.[uid])) return null;
    tx.update(ref, {
      aiStatus: 'generating',
      aiStartedAt: serverTimestamp(),
      aiGeneratorId: userId,
    });
    return data;
  });

/** Store the outcome only while this device still owns the generation; a late result is dropped. */
const finishAiGeneration = async (ref, userId, claimedAt, result) => {
  // Past the stale limit the same user may have restarted, which aiGeneratorId cannot tell apart.
  if (Date.now() - claimedAt > AI_STALE_MS) return;
  await runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    if (data?.aiStatus !== 'generating' || data.aiGeneratorId !== userId) return;
    tx.update(ref, result);
  });
};

/**
 * Cloudflare Worker'dan havuzu alıp oturuma yazar.
 * İki cihaz da çağırabilir; claimAiGeneration yalnızca birinin üretmesini sağlar (#14).
 */
export const generateAiPool = async (sessionId, userId, locale) => {
  const ref = doc(db, 'sessions', sessionId);
  const claimedAt = Date.now();
  const session = await claimAiGeneration(ref, userId);
  if (!session) return;

  let status = 0;
  let quota = false;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 60000);
  let moviePool = null;
  try {
    const url = process.env.EXPO_PUBLIC_CURATION_URL;
    if (!url) throw new Error('EXPO_PUBLIC_CURATION_URL is not set');
    const [a, b] = session.participants;
    const res = await fetch(url, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userA: session.curationResponses[a],
        userB: session.curationResponses[b],
        locale,
      }),
    });
    status = res.status;
    if (status === 429) quota = (await res.json().catch(() => null))?.error === 'quota';
    if (res.ok) {
      moviePool = (await res.json()).moviePool;
    }
  } catch (e) {
    // network/config failure: handled like any non-429 failure below
  } finally {
    clearTimeout(timer);
  }
  if (Array.isArray(moviePool) && moviePool.length > 0) {
    await finishAiGeneration(ref, userId, claimedAt, {
      moviePool,
      aiStatus: 'ready',
      aiMoviePoolGeneratedAt: serverTimestamp(),
    });
    return;
  }
  const attempts = (session.aiAttempts ?? 0) + 1;
  await finishAiGeneration(ref, userId, claimedAt, {
    aiAttempts: attempts,
    aiStatus: quota ? 'limit' : attempts >= MAX_AI_ATTEMPTS ? 'failed' : 'error',
  });
};

/** Oturumu sonlandır: partnerlere isDisbanded + sessionStatus senkronu. */
export const disbandSession = async (sessionId) => {
  await updateDoc(doc(db, 'sessions', sessionId), {
    isDisbanded: true,
    sessionStatus: 'completed',
  });
};
