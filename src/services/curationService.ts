import { runTransaction, serverTimestamp, updateDoc } from 'firebase/firestore';
import type { DocumentReference, Timestamp, UpdateData } from 'firebase/firestore';
import { providerFilter } from '../constants/platforms';
import type { Locale } from '../i18n/strings';
import type { CurationAnswers } from '../models/curation';
import type { PoolFilm } from '../models/film';
import type { AiStatus, Session } from '../models/session';
import { DEFAULT_REGION } from './deviceRegion';
import { db } from './firebaseConfig';
import { sessionRef } from './sessionRef';

/** Saves one person's answers in a single write. */
export const updateCurationResponses = async (
  sessionId: string,
  userId: string,
  curationPayload: CurationAnswers,
) => {
  await updateDoc(sessionRef(sessionId), {
    [`curationResponses.${userId}`]: {
      ...curationPayload,
      submittedAt: serverTimestamp(),
    },
  });
};

const MAX_AI_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 60000;
/** Longer than the request may take: a room still 'generating' past this limit is stalled (#14). */
export const AI_STALE_MS = 90000;

/** Null for a missing timestamp, or one the server has not set yet. */
export const toMillis = (timestamp: Timestamp | null | undefined) =>
  timestamp?.toMillis?.() ?? null;

/**
 * Did the generating device disappear? Without aiStartedAt (old rooms, or a write that has not
 * reached the server yet) a generation is never considered stalled.
 */
export const isAiGenerationStale = (session: Session | null | undefined, now = Date.now()) => {
  if (session?.aiStatus !== 'generating') return false;
  const started = toMillis(session.aiStartedAt);
  return started != null && now - started > AI_STALE_MS;
};

const STOPPED_STATUSES: (AiStatus | undefined)[] = ['error', 'failed', 'limit'];

/** Generation ended without films, or the generating device disappeared. */
export const isAiGenerationStopped = (session: Session | null | undefined) =>
  STOPPED_STATUSES.includes(session?.aiStatus) || isAiGenerationStale(session);

/** When the generation will count as stalled (epoch ms), or null if unknown. */
export const aiGenerationStaleAt = (session: Session | null | undefined) => {
  const started = toMillis(session?.aiStartedAt);
  return started == null ? null : started + AI_STALE_MS;
};

/**
 * Claims the generation for this device; null if another device is already on it.
 * When both phones press "Try again" at once, only one wins.
 */
const claimAiGeneration = async (ref: DocumentReference<Session>, userId: string) =>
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
const finishAiGeneration = async (
  ref: DocumentReference<Session>,
  userId: string,
  claimedAt: number,
  result: UpdateData<Session>,
) => {
  // Past the stale limit the same user may have restarted, which aiGeneratorId cannot tell apart.
  if (Date.now() - claimedAt > AI_STALE_MS) return;
  await runTransaction(db, async (tx) => {
    const data = (await tx.get(ref)).data();
    if (data?.aiStatus !== 'generating' || data.aiGeneratorId !== userId) return;
    tx.update(ref, result);
  });
};

interface PoolAnswer {
  moviePool?: PoolFilm[];
  quotaReached?: boolean;
}

/** Asks the Worker for films. Never throws: any failure is an answer without films. */
const requestPool = async (session: Session, locale: Locale): Promise<PoolAnswer> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const url = process.env.EXPO_PUBLIC_CURATION_URL;
    if (!url) throw new Error('EXPO_PUBLIC_CURATION_URL is not set');
    const [a, b] = session.participants;
    const response = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userA: session.curationResponses?.[a],
        userB: session.curationResponses?.[b],
        locale,
        ...(session.platforms?.length
          ? {
              platforms: providerFilter(session.platforms),
              region: session.region ?? DEFAULT_REGION,
            }
          : {}),
      }),
    });
    if (response.ok) return { moviePool: (await response.json()).moviePool };
    // The Worker also answers 429 to too many requests, which can be tried again.
    if (response.status === 429) return { quotaReached: (await response.json()).error === 'quota' };
    return {};
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
  }
};

const failureStatus = (quotaReached: boolean | undefined, attempts: number): AiStatus => {
  if (quotaReached) return 'limit';
  return attempts >= MAX_AI_ATTEMPTS ? 'failed' : 'error';
};

/**
 * Fetches the film pool from the Cloudflare Worker and stores it in the room.
 * Both phones may call it; claimAiGeneration lets only one of them generate (#14).
 */
export const generateAiPool = async (sessionId: string, userId: string, locale: Locale) => {
  const ref = sessionRef(sessionId);
  const claimedAt = Date.now();
  const session = await claimAiGeneration(ref, userId);
  if (!session) return;

  const { moviePool, quotaReached } = await requestPool(session, locale);
  if (Array.isArray(moviePool) && moviePool.length > 0) {
    await finishAiGeneration(ref, userId, claimedAt, {
      moviePool,
      aiStatus: 'ready',
      aiMoviePoolGeneratedAt: serverTimestamp(),
    });
    return;
  }
  const aiAttempts = (session.aiAttempts ?? 0) + 1;
  await finishAiGeneration(ref, userId, claimedAt, {
    aiAttempts,
    aiStatus: failureStatus(quotaReached, aiAttempts),
  });
};
