import { useCallback, useEffect, useRef, useState } from 'react';
import type { Locale } from '../../i18n/strings';
import type { Session } from '../../models/session';
import {
  aiGenerationStaleAt,
  generateAiPool,
  isAiGenerationStale,
  isAiGenerationStopped,
} from '../../services/curationService';

function allParticipantsHaveResponses(
  participants: Session['participants'] | undefined,
  responses: Session['curationResponses'],
) {
  if (!Array.isArray(participants) || participants.length < 2) return false;
  // submittedAt stays null until the server has confirmed the write.
  return participants.every((uid) => responses?.[uid]?.submittedAt != null);
}

interface Options {
  session: Session | null;
  sessionId: string | undefined;
  userId: string | null;
  locale: Locale;
}

/** Starts the film pool generation once both people have answered, and reports how it is going. */
export function useAiGeneration({ session, sessionId, userId, locale }: Options) {
  const startedRef = useRef(false);
  const [startFailed, setStartFailed] = useState(false);
  const [, setStaleTick] = useState(0);

  const aiStatus = session?.aiStatus ?? 'idle';
  const selectedMode = session?.selectedMode;
  const bothAnswered = allParticipantsHaveResponses(
    session?.participants,
    session?.curationResponses,
  );
  const poolEmpty = !session?.moviePool?.length;
  const isHost = session?.hostId === userId;
  const stale = isAiGenerationStale(session);
  // The claim never reached the server (e.g. offline), so the room itself still says 'idle'.
  const notStarted = startFailed && aiStatus === 'idle';

  // Nothing changes in the room when a run goes stale, so re-render at that moment.
  useEffect(() => {
    if (aiStatus !== 'generating') return undefined;
    const staleAt = aiGenerationStaleAt(session);
    if (staleAt == null) return undefined;
    const wait = Math.max(0, staleAt - Date.now()) + 500;
    const timer = setTimeout(() => setStaleTick((n) => n + 1), wait);
    return () => clearTimeout(timer);
  }, [aiStatus, session]);

  const start = useCallback(() => {
    if (!sessionId || !userId) return;
    startedRef.current = true;
    generateAiPool(sessionId, userId, locale).catch(() => {
      startedRef.current = false;
      setStartFailed(true);
    });
  }, [sessionId, userId, locale]);

  // Either phone starts the first generation, so it does not depend on the host staying (#14).
  // Only the host restarts a stalled one by itself; the partner gets a retry button.
  useEffect(() => {
    const canStart = aiStatus === 'idle' || stale;
    if (!canStart) {
      startedRef.current = false;
      return;
    }
    if (startedRef.current || notStarted) return;
    if (!bothAnswered || selectedMode !== 'ai' || !poolEmpty) return;
    if (stale && !isHost) return;
    start();
  }, [aiStatus, stale, notStarted, bothAnswered, poolEmpty, isHost, selectedMode, start]);

  const retry = () => {
    setStartFailed(false);
    start();
  };

  return {
    aiStatus,
    bothAnswered,
    stale,
    notStarted,
    // error: retry allowed; failed: retries used up; limit: daily AI cap reached (Worker 429);
    // stale: the generating phone left mid-run, anyone can take over (#14).
    stopped: isAiGenerationStopped(session) || notStarted,
    canRetry: aiStatus === 'error' || stale || notStarted,
    retry,
  };
}

export type Generation = ReturnType<typeof useAiGeneration>;
