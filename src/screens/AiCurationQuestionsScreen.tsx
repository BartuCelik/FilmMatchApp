import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AlertStrip } from '../components/common/AlertStrip';
import { AppButton } from '../components/common/AppButton';
import { AiConsent } from '../components/curation/AiConsent';
import { FavoriteFilmStep } from '../components/curation/FavoriteFilmStep';
import { PoolStatus } from '../components/curation/PoolStatus';
import { ProgressBar } from '../components/curation/ProgressBar';
import { RedLinesStep } from '../components/curation/RedLinesStep';
import { TasteStep } from '../components/curation/TasteStep';
import { VibeStep } from '../components/curation/VibeStep';
import { useAiConsent } from '../components/curation/useAiConsent';
import { useAiGeneration } from '../components/curation/useAiGeneration';
import { useCurationAnswers } from '../components/curation/useCurationAnswers';
import { useKeyboardScroll } from '../components/curation/useKeyboardScroll';
import { People } from '../components/room/People';
import { Room } from '../components/room/Room';
import { RoomHeader } from '../components/room/RoomHeader';
import { FilmPalettes } from '../constants/Colors';
import { SCREEN_MARGIN } from '../constants/layout';
import { stepIn, stepOut } from '../constants/motion';
import { useBackButton } from '../hooks/useBackButton';
import { useI18n } from '../hooks/useI18n';
import { useLiveSession } from '../hooks/useLiveSession';
import type { TranslationKey } from '../i18n/strings';
import type { Session, SessionMode } from '../models/session';
import type { ScreenProps } from '../navigation/types';
import { getCurrentUserId } from '../services/authService';
import { errorKey } from '../services/errors';
import { leaveAiMode } from '../services/sessionService';
import { useSessionParams } from '../store/sessionStore';

const STEPS = [VibeStep, TasteStep, FavoriteFilmStep, RedLinesStep];

/** Two quick presses can arrive before the next render, so this stops at the first question. */
const previousStep = (step: number) => Math.max(0, step - 1);

/** Where the room goes next: another mode once AI mode was left, 'ai' once its pool is ready. */
function swipeModeOf(session: Session | null) {
  if (!session || session.sessionStatus === 'completed') return null;
  if (session.selectedMode && session.selectedMode !== 'ai') return session.selectedMode;
  return session.aiStatus === 'ready' ? 'ai' : null;
}

export default function AiCurationQuestionsScreen({
  navigation,
}: ScreenProps<'AiCurationQuestions'>) {
  const { t, locale } = useI18n();
  const { sessionId } = useSessionParams();
  const userId = getCurrentUserId();
  const { session, offline, leave } = useLiveSession(navigation, sessionId);
  const generation = useAiGeneration({ session, sessionId, userId, locale });
  const { consent, giveConsent } = useAiConsent();
  const { scrollViewRef, onLayout, onContentSizeChange } = useKeyboardScroll();

  const [currentStep, setCurrentStep] = useState(0);
  const { answers, changeAnswers, submit, submitting, submitted, submitErrorKey } =
    useCurationAnswers({ sessionId, userId });
  const [switchingMode, setSwitchingMode] = useState(false);
  const [switchErrorKey, setSwitchErrorKey] = useState<TranslationKey | null>(null);

  // When AI mode fails (#20) or one person declines it (#37), both phones move on together.
  const swipeMode = swipeModeOf(session);
  useEffect(() => {
    if (!swipeMode) return;
    navigation.replace('Swipe');
  }, [swipeMode, navigation]);

  const switchToMode = async (mode: SessionMode) => {
    if (!sessionId || switchingMode) return;
    setSwitchingMode(true);
    setSwitchErrorKey(null);
    try {
      await leaveAiMode(sessionId, mode);
    } catch (e) {
      setSwitchErrorKey(errorKey(e, 'mode_save_failed'));
    } finally {
      setSwitchingMode(false);
    }
  };

  const isLastStep = currentStep === STEPS.length - 1;

  const handlePrimaryPress = () => {
    if (isLastStep) {
      submit();
      return;
    }
    setCurrentStep((s) => s + 1);
    scrollViewRef.current?.scrollTo({ y: 0, animated: false });
  };

  // Someone who already answered and comes back must not answer again (#14).
  const answered = submitted || Boolean(userId && session?.curationResponses?.[userId]);
  const primaryDisabled =
    submitting ||
    (currentStep === 0 && answers.vibes.length === 0 && !answers.moodText.trim()) ||
    (currentStep === 1 && !answers.taste);
  const isHost = session?.hostId === userId;

  const goBack = () => {
    if (!answered && currentStep > 0) setCurrentStep(previousStep);
    else leave();
  };
  useBackButton(goBack);

  if (answered) {
    return (
      <Room palette={FilmPalettes.scifi}>
        <RoomHeader leavesRoom offline={offline} onBack={goBack}>
          <People isHost={isHost} />
        </RoomHeader>
        {switchErrorKey ? <AlertStrip message={t(switchErrorKey)} style={styles.error} /> : null}
        <Animated.View style={styles.flex} entering={stepIn}>
          <PoolStatus
            generation={generation}
            isHost={isHost}
            switchingMode={switchingMode}
            onSwitchMode={switchToMode}
          />
        </Animated.View>
      </Room>
    );
  }

  if (!consent) {
    return (
      <Room>
        <RoomHeader leavesRoom offline={offline} onBack={goBack} />
        {switchErrorKey ? <AlertStrip message={t(switchErrorKey)} style={styles.error} /> : null}
        {consent === false ? (
          <AiConsent
            onAccept={giveConsent}
            switchingMode={switchingMode}
            onSwitchMode={switchToMode}
          />
        ) : null}
      </Room>
    );
  }

  const Step = STEPS[currentStep];

  return (
    <Room>
      <RoomHeader
        leavesRoom={currentStep === 0}
        offline={offline}
        onBack={goBack}
        title={`${t('curation_step')} ${currentStep + 1} / ${STEPS.length}`}
      />
      <View style={styles.progress}>
        <ProgressBar value={(currentStep + 1) / STEPS.length} />
      </View>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          onLayout={onLayout}
          onContentSizeChange={onContentSizeChange}
        >
          <Animated.View key={currentStep} entering={stepIn} exiting={stepOut}>
            <Step answers={answers} onChange={changeAnswers} />
          </Animated.View>
        </ScrollView>
        {submitErrorKey ? <AlertStrip message={t(submitErrorKey)} style={styles.error} /> : null}
        <AppButton
          title={isLastStep ? t('curation_finish') : t('curation_next')}
          onPress={handlePrimaryPress}
          loading={submitting}
          disabled={primaryDisabled}
          style={styles.primary}
        />
      </KeyboardAvoidingView>
    </Room>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  progress: { paddingHorizontal: SCREEN_MARGIN, paddingTop: 2 },
  scroll: { flexGrow: 1, paddingHorizontal: SCREEN_MARGIN, paddingTop: 26, paddingBottom: 24 },
  error: { marginHorizontal: SCREEN_MARGIN, marginTop: 10 },
  primary: { marginHorizontal: SCREEN_MARGIN, marginVertical: 12 },
});
