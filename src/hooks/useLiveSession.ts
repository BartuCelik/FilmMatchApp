import { useEffect, useEffectEvent, useState } from 'react';
import { CommonActions } from '@react-navigation/native';
import { showAlert } from '../components/common/showAlert';
import type { Session } from '../models/session';
import type { RootNavigation, RootStackParamList } from '../navigation/types';
import { getCurrentUserId } from '../services/authService';
import { disbandSession, subscribeToSession } from '../services/sessionService';
import { clearSessionParams } from '../store/sessionStore';
import { useI18n } from './useI18n';
import { useOffline } from './useOffline';

// This phone is on its way out, so what still happens in the room no longer matters. Shared by all
// screens: the question of `leave` can stay open while the room moves on to the next screen.
let left = false;

interface Snapshot {
  sessionId: string;
  session: Session | null;
  synced: boolean;
}

/**
 * Live room data, and the way out. When the room ends or disappears, moves once to the screen that
 * says so. `leave` ends the room for both people, after asking if the partner may be in it;
 * `leave({ endRoom: false })` only goes home.
 */
export function useLiveSession(navigation: RootNavigation, sessionId: string | undefined) {
  const { t } = useI18n();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);

  const showRoomEnded = useEffectEvent((params: RootStackParamList['RoomEnded']) => {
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
    left = false;
    let hostId: string | undefined;
    const end = (reason: RootStackParamList['RoomEnded']['reason']) => {
      if (left) return;
      left = true;
      showRoomEnded({ reason, isHost: hostId === getCurrentUserId() });
    };
    return subscribeToSession(
      sessionId,
      (session, synced) => {
        if (left) return;
        setSnapshot({ sessionId, session, synced });
        hostId = session?.hostId ?? hostId;
        if (!session) end('missing');
        else if (session.isDisbanded || session.sessionStatus === 'completed') end('ended');
      },
      () => {
        if (left) return;
        setSnapshot({ sessionId, session: null, synced: true });
        end('missing');
      },
    );
  }, [sessionId]);

  // A snapshot of the previous room must not be shown for a new one.
  const current = snapshot?.sessionId === sessionId ? snapshot : null;
  const session = current?.session ?? null;
  const loading = Boolean(sessionId) && !current;
  const offline = useOffline(current ? current.synced : !loading);

  const leave = ({ endRoom = true }: { endRoom?: boolean } = {}) => {
    const goHome = () => {
      // The room may have ended while the question was open.
      if (left) return;
      left = true;
      // Without a connection this is sent once it is back; nobody should wait for it.
      if (endRoom && sessionId) disbandSession(sessionId).catch(() => {});
      navigation.popToTop();
    };
    if (!endRoom || session?.participants?.length === 1) {
      goHome();
      return;
    }
    showAlert(t('leave_title'), t('leave_body'), [
      { text: t('leave_cancel'), style: 'cancel' },
      { text: t('room_leave'), style: 'destructive', onPress: goHome },
    ]);
  };

  return { session, loading, offline, leave };
}
