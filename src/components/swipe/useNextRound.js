import { useState } from 'react';
import { disbandSession, startNextRound } from '../../services/sessionService';
import { setSessionParams } from '../../store/sessionStore';

/** Takes this phone to the room of the next round; the partner follows with the same button. */
export function useNextRound({ session, sessionId, userId, navigation }) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(false);

  const start = async () => {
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
