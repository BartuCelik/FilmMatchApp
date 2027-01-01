import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { Colors, FilmPalettes } from '../../constants/Colors';
import { SCREEN_MARGIN } from '../../constants/layout';
import { useI18n } from '../../hooks/useI18n';
import { AppButton } from '../common/AppButton';
import { AppText } from '../common/AppText';
import { TornTicket } from '../room/TornTicket';
import { FilmTicket } from '../ticket/FilmTicket';
import { OtherModes } from './OtherModes';
import type { SwitchModeProps } from './types';
import type { useAiGeneration } from './useAiGeneration';

const POOL_SIZE = 8;
const BAR_MS = 320;
const SMALL_TICKET = { width: 180, height: 243 };

type Generation = ReturnType<typeof useAiGeneration>;

function stoppedMessageKey({ aiStatus, stale }: Generation) {
  if (aiStatus === 'limit') return 'curation_quota_reached';
  if (stale) return 'curation_stalled';
  return aiStatus === 'failed' ? 'curation_failed_final' : 'curation_failed';
}

function Bar({ index, time }: { index: number; time: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: time.get() > index ? 1 : 0.25 }));
  return <Animated.View style={[styles.bar, style]} />;
}

/** Eight bars that fill one after the other; how long the AI takes is not known. */
function TicketBars() {
  const time = useSharedValue(0);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (reduceMotion) return;
    const end = POOL_SIZE + 1;
    time.set(withRepeat(withTiming(end, { duration: end * BAR_MS, easing: Easing.linear }), -1));
  }, [reduceMotion, time]);
  return (
    <View style={styles.bars}>
      {Array.from({ length: POOL_SIZE }, (_, index) => (
        <Bar key={index} index={index} time={time} />
      ))}
    </View>
  );
}

function TicketFan() {
  return (
    <View style={styles.fan} aria-hidden>
      <FilmTicket {...SMALL_TICKET} palette={FilmPalettes.romance} style={styles.fanLeft} />
      <FilmTicket {...SMALL_TICKET} palette={FilmPalettes.comedy} style={styles.fanRight} />
      <FilmTicket {...SMALL_TICKET} palette={FilmPalettes.mystery} style={styles.fanTop} />
    </View>
  );
}

interface Props extends SwitchModeProps {
  generation: Generation;
  isHost: boolean;
}

/** What happens after this person has answered: waiting, preparing the films, or what went wrong. */
export function PoolStatus({ generation, isHost, switchingMode, onSwitchMode }: Props) {
  const { t } = useI18n();

  if (!generation.bothAnswered) {
    return (
      <ScrollView contentContainerStyle={styles.center}>
        <TornTicket isHost={isHost} missing={isHost ? 'guest' : 'host'} />
        <AppText variant="question" style={styles.title}>
          {t('curation_partner_waiting')}
        </AppText>
      </ScrollView>
    );
  }

  if (!generation.stopped) {
    return (
      <ScrollView contentContainerStyle={styles.center}>
        <TicketFan />
        <AppText variant="question" style={styles.title}>
          {t('curation_generating_title')}
        </AppText>
        <AppText style={styles.text}>{t('curation_generating')}</AppText>
        <TicketBars />
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.center}>
      <TornTicket isHost={isHost} />
      <AppText style={styles.text} accessibilityRole="alert">
        {t(stoppedMessageKey(generation))}
      </AppText>
      <View style={styles.buttons}>
        {generation.canRetry ? (
          <AppButton title={t('common_retry')} onPress={generation.retry} />
        ) : null}
        {/* It could not start for lack of a connection, and changing the mode needs one too. */}
        {generation.notStarted ? null : (
          <OtherModes disabled={switchingMode} onSwitchMode={onSwitchMode} />
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: SCREEN_MARGIN,
    paddingBottom: 40,
  },
  title: { marginTop: 40, textAlign: 'center' },
  text: { marginTop: 14, marginHorizontal: 16, textAlign: 'center' },
  fan: { height: 262, alignItems: 'center' },
  fanLeft: {
    position: 'absolute',
    top: 14,
    transform: [{ translateX: -52 }, { rotate: '-11deg' }],
  },
  fanRight: { position: 'absolute', top: 14, transform: [{ translateX: 52 }, { rotate: '10deg' }] },
  fanTop: { transform: [{ rotate: '-1deg' }] },
  bars: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 34 },
  bar: { width: 28, height: 8, borderRadius: 4, backgroundColor: Colors.accent },
  buttons: { marginTop: 30, gap: 10 },
});
