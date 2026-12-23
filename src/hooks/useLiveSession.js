import { useEffect, useEffectEvent, useState } from 'react';
import { Alert } from 'react-native';
import { CommonActions } from '@react-navigation/native';
import { subscribeToSession } from '../services/sessionService';
import { clearSessionParams } from '../store/sessionStore';
import { useI18n } from './useI18n';

/** Live room data. When the room ends or disappears, tells the user once and returns to Home. */
export function useLiveSession(navigation, sessionId) {
  const { t } = useI18n();
  const [snapshot, setSnapshot] = useState(null);

  // Reads the current language without resubscribing when it changes.
  const leaveRoom = useEffectEvent((bodyKey) => {
    Alert.alert(
      t('session_ended_title'),
      t(bodyKey),
      [
        {
          text: t('common_ok'),
          onPress: () => {
            clearSessionParams();
            navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Home' }] }));
          },
        },
      ],
      { cancelable: false },
    );
  });

  useEffect(() => {
    if (!sessionId) return undefined;
    let ended = false;
    const end = (bodyKey) => {
      if (ended) return;
      ended = true;
      leaveRoom(bodyKey);
    };
    return subscribeToSession(
      sessionId,
      (session) => {
        if (ended) return;
        setSnapshot({ sessionId, session });
        if (!session) end('session_missing_body');
        else if (session.isDisbanded || session.sessionStatus === 'completed') {
          end('session_ended_body');
        }
      },
      () => {
        setSnapshot({ sessionId, session: null });
        end('session_missing_body');
      },
    );
  }, [sessionId]);

  // A snapshot of the previous room must not be shown for a new one.
  const current = snapshot?.sessionId === sessionId ? snapshot : null;
  return { session: current?.session ?? null, loading: Boolean(sessionId) && !current };
}
