import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AlertStrip } from '../components/common/AlertStrip';
import { AppButton } from '../components/common/AppButton';
import { FavoriteFilmStep } from '../components/curation/FavoriteFilmStep';
import { PoolStatus } from '../components/curation/PoolStatus';
import { ProgressBar } from '../components/curation/ProgressBar';
import { RedLinesStep } from '../components/curation/RedLinesStep';
import { TasteStep } from '../components/curation/TasteStep';
import { VibeStep } from '../components/curation/VibeStep';
import { useAiGeneration } from '../components/curation/useAiGeneration';
import { useKeyboardScroll } from '../components/curation/useKeyboardScroll';
import { People } from '../components/room/People';
import { Room } from '../components/room/Room';
import { RoomHeader } from '../components/room/RoomHeader';
import { FilmPalettes } from '../constants/Colors';
import { stepIn, stepOut } from '../constants/motion';
import { useI18n } from '../hooks/useI18n';
import { useLiveSession } from '../hooks/useLiveSession';
import { getCurrentUserId } from '../services/authService';
import { updateCurationResponses } from '../services/curationService';
import { errorKey } from '../services/errors';
import { setSessionSelectedMode } from '../services/sessionService';
import { setSessionParams, useSessionParams } from '../store/sessionStore';

const STEPS = [VibeStep, TasteStep, FavoriteFilmStep, RedLinesStep];

const EMPTY_ANSWERS = {
  vibes: [],
  moodText: '',
  taste: null,
  favoriteFilm: '',
  redLines: [],
  redLinesText: '',
};

/** Where the room goes next: another mode once AI mode was left, 'ai' once its pool is ready. */
function matchModeOf(session) {
  if (!session || session.sessionStatus === 'completed') return null;
  if (session.selectedMode && session.selectedMode !== 'ai') return session.selectedMode;
  return session.aiStatus === 'ready' ? 'ai' : null;
}

export default function AiCurationQuestionsScreen({ navigation }) {
  const { t, locale } = useI18n();
  const { sessionId } = useSessionParams();
  const userId = getCurrentUserId();
  const { session } = useLiveSession(navigation, sessionId);
  const generation = useAiGeneration({ session, sessionId, userId, locale });
  const { scrollViewRef, onScroll, onFieldFocus } = useKeyboardScroll();

  const [currentStep, setCurrentStep] = useState(0);
  const [answers, setAnswers] = useState(EMPTY_ANSWERS);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [wizardDone, setWizardDone] = useState(false);
  const [switchingMode, setSwitchingMode] = useState(false);

  // When AI mode fails, both phones move on to films or series together (#20).
  const matchMode = matchModeOf(session);
  useEffect(() => {
    if (!matchMode) return;
    setSessionParams({ mode: matchMode });
    navigation.replace('Match');
  }, [matchMode, navigation]);

  const switchToMode = async (mode) => {
    if (switchingMode) return;
    setSwitchingMode(true);
    setError('');
    try {
      await setSessionSelectedMode(sessionId, mode);
    } catch (e) {
      setError(t(errorKey(e, 'mode_save_failed')));
    } finally {
      setSwitchingMode(false);
    }
  };

  const isLastStep = currentStep === STEPS.length - 1;

  const handlePrimaryPress = async () => {
    if (!isLastStep) {
      setCurrentStep((s) => s + 1);
      scrollViewRef.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    if (!sessionId || !userId) {
      setError(t('curation_save_failed'));
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      await updateCurationResponses(sessionId, userId, {
        ...answers,
        moodText: answers.moodText.trim(),
        favoriteFilm: answers.favoriteFilm.trim(),
        redLinesText: answers.redLinesText.trim(),
      });
      setWizardDone(true);
    } catch (e) {
      setError(t(errorKey(e, 'curation_save_failed')));
    } finally {
      setSubmitting(false);
    }
  };

  // Someone who already answered and comes back must not answer again (#14).
  const answered = wizardDone || Boolean(userId && session?.curationResponses?.[userId]);
  const primaryDisabled =
    submitting ||
    (currentStep === 0 && answers.vibes.length === 0 && !answers.moodText.trim()) ||
    (currentStep === 1 && !answers.taste);
  const isHost = session?.hostId === userId;
  const errorStrip = error ? <AlertStrip message={error} style={styles.error} /> : null;

  if (answered) {
    return (
      <Room palette={FilmPalettes.scifi}>
        <RoomHeader icon="close" backLabel={t('room_leave')} onBack={() => navigation.popToTop()}>
          <People isHost={isHost} />
        </RoomHeader>
        {errorStrip}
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

  const Step = STEPS[currentStep];
  const goBack = () => (currentStep > 0 ? setCurrentStep(currentStep - 1) : navigation.popToTop());

  return (
    <Room>
      <RoomHeader
        icon={currentStep > 0 ? 'chevron-back' : 'close'}
        backLabel={currentStep > 0 ? undefined : t('room_leave')}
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
          scrollEventThrottle={16}
          onScroll={onScroll}
        >
          <Animated.View key={currentStep} entering={stepIn} exiting={stepOut}>
            <Step
              answers={answers}
              onChange={(changes) => setAnswers((prev) => ({ ...prev, ...changes }))}
              onFieldFocus={onFieldFocus}
            />
          </Animated.View>
        </ScrollView>
        {errorStrip}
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
  progress: { paddingHorizontal: 22, paddingTop: 2 },
  scroll: { flexGrow: 1, paddingHorizontal: 22, paddingTop: 26, paddingBottom: 24 },
  error: { marginHorizontal: 22, marginTop: 10 },
  primary: { marginHorizontal: 22, marginVertical: 12 },
});
