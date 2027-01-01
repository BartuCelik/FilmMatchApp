import { useState } from 'react';
import type { Session } from '../../models/session';
import type { RootNavigation } from '../../navigation/types';
import { disbandSession, startNextRound } from '../../services/sessionService';
import { setSessionParams } from '../../store/sessionStore';

interface Options {
  session: Session | null;
  sessionId: string | undefined;
  userId: string | null;
  navigation: RootNavigation;
}

/** Takes this phone to the room of the next round; the partner follows with the same button. */
export function useNextRound({ session, sessionId, userId, navigation }: Options) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(false);

  const start = async () => {
    if (!sessionId || !userId) {
      setError(true);
      return;
    }
    setError(false);
    setStarting(true);
    try {
      const next = await startNextRound(sessionId, userId, () => navigation.isFocused());
      if (!next) return;
      if (!navigation.isFocused()) {
        // The person went home meanwhile, so the partner must not wait for them there.
        disbandSession(next.sessionId).catch(() => {});
        return;
      }
      setSessionParams(next);
      navigation.replace('ModeSelection', { nextRound: true });
    } catch {
      setError(true);
      setStarting(false);
    }
  };

  return { start, starting, error, partnerStarted: Boolean(session?.nextSessionId) && !starting };
}

export type NextRound = ReturnType<typeof useNextRound>;
