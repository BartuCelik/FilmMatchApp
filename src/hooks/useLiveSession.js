import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { CommonActions } from '@react-navigation/native';
import { getCurrentUserId } from '../services/authService';
import { disbandSession, subscribeToSession } from '../services/sessionService';
import { clearSessionParams } from '../store/sessionStore';
import { useI18n } from './useI18n';

/**
 * Live room data, and the way out. When the room ends or disappears, moves once to the screen that
 * says so. `leave` ends the room for both people, after asking if the partner may be in it;
 * `leave({ endRoom: false })` only goes home.
 */
export function useLiveSession(navigation, sessionId) {
  const { t } = useI18n();
  const [snapshot, setSnapshot] = useState(null);
  // This phone is on its way out, so what still happens in the room no longer matters.
  const leftRef = useRef(false);

  const showRoomEnded = useEffectEvent((params) => {
    clearSessionParams();
    navigation.dispatch(
      CommonActions.reset({
        index: 1,
        routes: [{ name: 'Home' }, { name: 'RoomEnded', params }],
      }),
    );
  });

  useEffect(() => {
    if (!sessionId) return undefined;
    leftRef.current = false;
    let hostId;
    const end = (reason) => {
      if (leftRef.current) return;
      leftRef.current = true;
      showRoomEnded({ reason, isHost: hostId === getCurrentUserId() });
    };
    return subscribeToSession(
      sessionId,
      (session) => {
        if (leftRef.current) return;
        setSnapshot({ sessionId, session });
        hostId = session?.hostId ?? hostId;
        if (!session) end('missing');
        else if (session.isDisbanded || session.sessionStatus === 'completed') end('ended');
      },
      () => {
        if (leftRef.current) return;
        setSnapshot({ sessionId, session: null });
        end('missing');
      },
    );
  }, [sessionId]);

  // A snapshot of the previous room must not be shown for a new one.
  const current = snapshot?.sessionId === sessionId ? snapshot : null;
  const session = current?.session ?? null;

  const leave = ({ endRoom = true } = {}) => {
    const goHome = () => {
      // The room may have ended while the question was open.
      if (leftRef.current) return;
      leftRef.current = true;
      // Without a connection this is sent once it is back; nobody should wait for it.
      if (endRoom && sessionId) disbandSession(sessionId).catch(() => {});
      navigation.popToTop();
    };
    if (!endRoom || session?.participants?.length === 1) {
      goHome();
      return;
    }
    Alert.alert(t('leave_title'), t('leave_body'), [
      { text: t('leave_cancel'), style: 'cancel' },
      { text: t('room_leave'), style: 'destructive', onPress: goHome },
    ]);
  };

  return { session, loading: Boolean(sessionId) && !current, leave };
}
