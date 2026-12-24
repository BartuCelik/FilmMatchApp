import { useEffect, useEffectEvent, useState } from 'react';
import { CommonActions } from '@react-navigation/native';
import { subscribeToSession } from '../services/sessionService';
import { clearSessionParams } from '../store/sessionStore';

/** Live room data. When the room ends or disappears, moves once to the screen that says so. */
export function useLiveSession(navigation, sessionId) {
  const [snapshot, setSnapshot] = useState(null);

  const leaveRoom = useEffectEvent((reason) => {
    clearSessionParams();
    navigation.dispatch(
      CommonActions.reset({
        index: 1,
        routes: [{ name: 'Home' }, { name: 'RoomEnded', params: { reason } }],
      }),
    );
  });

  useEffect(() => {
    if (!sessionId) return undefined;
    let ended = false;
    const end = (reason) => {
      if (ended) return;
      ended = true;
      leaveRoom(reason);
    };
    return subscribeToSession(
      sessionId,
      (session) => {
        if (ended) return;
        setSnapshot({ sessionId, session });
        if (!session) end('missing');
        else if (session.isDisbanded || session.sessionStatus === 'completed') end('ended');
      },
      () => {
        setSnapshot({ sessionId, session: null });
        end('missing');
      },
    );
  }, [sessionId]);

  // A snapshot of the previous room must not be shown for a new one.
  const current = snapshot?.sessionId === sessionId ? snapshot : null;
  return { session: current?.session ?? null, loading: Boolean(sessionId) && !current };
}
