import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '../components/common/AppButton';
import { AppText } from '../components/common/AppText';
import { WedgeBackground } from '../components/common/WedgeBackground';
import { FavoriteFilmStep } from '../components/curation/FavoriteFilmStep';
import { RedLinesStep } from '../components/curation/RedLinesStep';
import { TasteStep } from '../components/curation/TasteStep';
import { VibeStep } from '../components/curation/VibeStep';
import { useAiGeneration } from '../components/curation/useAiGeneration';
import { useKeyboardScroll } from '../components/curation/useKeyboardScroll';
import { Colors } from '../constants/Colors';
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

function stoppedMessageKey(aiStatus, stale) {
  if (aiStatus === 'limit') return 'curation_quota_reached';
  if (stale) return 'curation_stalled';
  return aiStatus === 'failed' ? 'curation_failed_final' : 'curation_failed';
}

/** Where the room goes next: films or series once AI mode was left, 'ai' once its pool is ready. */
function matchModeOf(session) {
  if (!session || session.sessionStatus === 'completed') return null;
  if (session.selectedMode === 'movie' || session.selectedMode === 'tv') {
    return session.selectedMode;
  }
  return session.aiStatus === 'ready' ? 'ai' : null;
}

export default function AiCurationQuestionsScreen({ navigation }) {
  const { t, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const { username = '', sessionId } = useSessionParams();
  const userId = getCurrentUserId();
  const { session } = useLiveSession(navigation, sessionId);
  const generation = useAiGeneration({ session, sessionId, userId, locale });
  const { scrollViewRef, onScroll, onFieldFocus } = useKeyboardScroll();

  const [currentStep, setCurrentStep] = useState(0);
  const [answers, setAnswers] = useState(EMPTY_ANSWERS);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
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
    setSubmitError('');
    try {
      await setSessionSelectedMode(sessionId, mode);
    } catch (e) {
      setSubmitError(t(errorKey(e, 'mode_save_failed')));
    } finally {
      setSwitchingMode(false);
    }
  };

  const isLastStep = currentStep === STEPS.length - 1;

  const handlePrimaryPress = async () => {
    if (!isLastStep) {
      setCurrentStep((s) => s + 1);
      return;
    }
    if (!sessionId || !userId) {
      setSubmitError(t('curation_save_failed'));
      return;
    }

    setSubmitError('');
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
      setSubmitError(t(errorKey(e, 'curation_save_failed')));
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

  const partnerWaiting = answered && !generation.bothAnswered;
  const poolGenerating = answered && generation.bothAnswered && !generation.stopped;
  const poolFailed = answered && generation.bothAnswered && generation.stopped;
  const waitingText = partnerWaiting
    ? t('curation_partner_waiting')
    : poolGenerating
      ? t('curation_generating')
      : '';

  const Step = STEPS[currentStep];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.root}>
        <WedgeBackground shape="list" />
        <KeyboardAvoidingView
          style={styles.keyboardAvoid}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
        >
          <ScrollView
            ref={scrollViewRef}
            contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 120 }]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={onScroll}
          >
            <AppText variant="kicker">{t('mode_ai_title')}</AppText>
            <AppText variant="screenTitle" style={styles.titleHero}>
              {t('curation_title')}
              {username ? `, ${username}` : ''}
            </AppText>

            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${((currentStep + 1) / STEPS.length) * 100}%` },
                ]}
              />
            </View>
            <AppText variant="caption" style={styles.stepMeta}>
              {t('curation_step')} {currentStep + 1} / {STEPS.length}
            </AppText>

            <Step
              answers={answers}
              onChange={(changes) => setAnswers((prev) => ({ ...prev, ...changes }))}
              onFieldFocus={onFieldFocus}
            />

            {submitError ? (
              <AppText variant="error" style={styles.error}>
                {submitError}
              </AppText>
            ) : null}

            {waitingText ? (
              <View style={styles.banner}>
                <ActivityIndicator color={Colors.gold} />
                <AppText variant="bodyStrong" style={styles.bannerText}>
                  {waitingText}
                </AppText>
              </View>
            ) : null}

            {poolFailed ? (
              <>
                <AppText variant="error" style={styles.error}>
                  {t(stoppedMessageKey(generation.aiStatus, generation.stale))}
                </AppText>
                {generation.canRetry ? (
                  <AppButton
                    title={t('curation_retry')}
                    onPress={generation.retry}
                    style={styles.primaryBtn}
                  />
                ) : null}
                {/* A room that never started generating cannot leave AI mode, only retry. */}
                {generation.notStarted ? null : (
                  <View style={styles.modeSwitchRow}>
                    <AppButton
                      title={t('mode_movie_title')}
                      variant="secondary"
                      onPress={() => switchToMode('movie')}
                      disabled={switchingMode}
                      style={styles.modeSwitchBtn}
                    />
                    <AppButton
                      title={t('mode_tv_title')}
                      variant="secondary"
                      onPress={() => switchToMode('tv')}
                      disabled={switchingMode}
                      style={styles.modeSwitchBtn}
                    />
                  </View>
                )}
              </>
            ) : null}

            {answered ? null : (
              <AppButton
                title={isLastStep ? t('curation_finish') : t('curation_next')}
                onPress={handlePrimaryPress}
                loading={submitting}
                disabled={primaryDisabled}
                style={styles.primaryBtn}
              />
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  keyboardAvoid: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 16,
  },
  titleHero: {
    marginTop: 8,
    letterSpacing: 0.2,
  },
  progressTrack: {
    marginTop: 22,
    height: 6,
    borderRadius: 4,
    backgroundColor: Colors.surface2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: Colors.accent,
  },
  stepMeta: {
    marginTop: 8,
    color: Colors.textMuted,
  },
  error: {
    marginTop: 14,
  },
  banner: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.surface,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  bannerText: {
    flex: 1,
    color: Colors.textPrimary,
  },
  primaryBtn: {
    marginTop: 22,
  },
  modeSwitchRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  modeSwitchBtn: {
    flex: 1,
  },
});
