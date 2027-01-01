import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { ModeChoice } from '../components/mode/ModeChoice';
import { WaitingForPartner } from '../components/mode/WaitingForPartner';
import { People } from '../components/room/People';
import { Room } from '../components/room/Room';
import { RoomHeader } from '../components/room/RoomHeader';
import { stepIn, stepOut } from '../constants/motion';
import { useBackButton } from '../hooks/useBackButton';
import { useI18n } from '../hooks/useI18n';
import { useLiveSession } from '../hooks/useLiveSession';
import type { SessionMode } from '../models/session';
import type { ScreenProps } from '../navigation/types';
import { getCurrentUserId } from '../services/authService';
import { errorKey } from '../services/errors';
import { setSessionPlatform, setSessionSelectedMode } from '../services/sessionService';
import { useSessionParams } from '../store/sessionStore';

export default function ModeSelectionScreen({ navigation, route }: ScreenProps<'ModeSelection'>) {
  const { t } = useI18n();
  const { sessionId } = useSessionParams();
  const { session, offline, leave } = useLiveSession(navigation, sessionId);
  useBackButton(leave);
  const [pressedMode, setPressedMode] = useState<SessionMode | null>(null);
  const [error, setError] = useState('');

  const isPartnerReady = session?.participants?.length === 2;
  const platforms = session?.platforms ?? [];
  // An ended room keeps its mode, but must lead home instead.
  const selectedMode = session?.sessionStatus === 'completed' ? null : session?.selectedMode;

  useEffect(() => {
    if (!selectedMode) return;
    navigation.replace(selectedMode === 'ai' ? 'AiCurationQuestions' : 'Swipe');
  }, [selectedMode, navigation]);

  const selectMode = async (mode: SessionMode) => {
    if (!sessionId) return;
    setPressedMode(mode);
    setError('');
    try {
      await setSessionSelectedMode(sessionId, mode);
    } catch (e) {
      setPressedMode(null);
      setError(t(errorKey(e, 'mode_save_failed')));
    }
  };

  const togglePlatform = async (id: number) => {
    if (!sessionId) return;
    setError('');
    try {
      await setSessionPlatform(sessionId, id, !platforms.includes(id));
    } catch {
      setError(t('mode_platforms_failed'));
    }
  };

  const step = isPartnerReady ? 'choose' : 'wait';
  return (
    <Room>
      <RoomHeader leavesRoom offline={offline} onBack={leave}>
        {isPartnerReady ? <People isHost={session.hostId === getCurrentUserId()} /> : null}
      </RoomHeader>
      {session ? (
        <Animated.View key={step} style={styles.step} entering={stepIn} exiting={stepOut}>
          {isPartnerReady ? (
            <ModeChoice
              region={session.region}
              platforms={platforms}
              pressedMode={pressedMode}
              error={error}
              onSelectMode={selectMode}
              onTogglePlatform={togglePlatform}
            />
          ) : (
            <WaitingForPartner code={session.code} nextRound={route.params?.nextRound} />
          )}
        </Animated.View>
      ) : null}
    </Room>
  );
}

const styles = StyleSheet.create({ step: { flex: 1 } });
