import { useState } from 'react';
import { startNextRound } from '../../services/sessionService';
import { setSessionParams } from '../../store/sessionStore';

/** Takes this phone to the room of the next round; the partner follows with the same button. */
export function useNextRound({ session, sessionId, userId, navigation }) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(false);

  const start = async () => {
    setError(false);
    setStarting(true);
    try {
      setSessionParams(await startNextRound(sessionId, userId));
      navigation.replace('ModeSelection');
    } catch {
      setError(true);
      setStarting(false);
    }
  };

  return { start, starting, error, partnerStarted: Boolean(session?.nextSessionId) && !starting };
}
