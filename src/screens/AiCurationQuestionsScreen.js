import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '../components/common/AppButton';
import { AppText } from '../components/common/AppText';
import { WedgeBackground } from '../components/common/WedgeBackground';
import { useI18n } from '../hooks/useI18n';
import { GradientEnergySlider } from '../components/common/GradientEnergySlider';
import { Colors } from '../constants/Colors';
import { auth } from '../services/firebaseConfig';
import { isSessionDisbanded, requestDisbandNavigation } from '../hooks/useSessionDisbandSync';
import { setSessionParams, useMergedRouteParams } from '../services/navigationService';
import {
  aiGenerationStaleAt,
  generateAiPool,
  isAiGenerationStale,
  setSessionSelectedMode,
  subscribeToSession,
  updateCurationResponses,
} from '../services/sessionService';

const STEPS = 3;
const MOOD_PRESETS = [
  { key: 'mutlu', emoji: '😀', label: 'Neşeli' },
  { key: 'sakin', emoji: '😌', label: 'Sakin' },
  { key: 'nostaljik', emoji: '🎞️', label: 'Nostaljik' },
  { key: 'gergin', emoji: '😬', label: 'Gergin' },
  { key: 'romantik', emoji: '💜', label: 'Romantik' },
];

const RED_LINE_CHIPS = ['Korku', 'Şiddet', 'Eski', 'Uzun'];

function allParticipantsHaveResponses(participants, responses) {
  if (!Array.isArray(participants) || participants.length < 2) return false;
  // submittedAt stays null until the server has confirmed the write.
  return participants.every((uid) => responses?.[uid]?.submittedAt != null);
}

export default function AiCurationQuestionsScreen({ navigation, route }) {
  const { t, locale } = useI18n();
  const merged = useMergedRouteParams(route);
  const { username = '', sessionId } = merged;
  const userId = auth.currentUser?.uid ?? null;

  const [sessionSnap, setSessionSnap] = useState(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [moodPreset, setMoodPreset] = useState(null);
  const [moodText, setMoodText] = useState('');
  const [energy, setEnergy] = useState(50);
  const [redLineSet, setRedLineSet] = useState(() => new Set());
  const [redLinesText, setRedLinesText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [wizardDone, setWizardDone] = useState(false);
  const aiReadyNavigatedRef = useRef(false);
  const aiStartedRef = useRef(false);
  const modeSwitchNavigatedRef = useRef(false);
  const [startFailed, setStartFailed] = useState(false);
  const [staleTick, setStaleTick] = useState(0);
  const [switchingMode, setSwitchingMode] = useState(false);
  const scrollViewRef = useRef(null);
  const moodInputRef = useRef(null);
  const redLinesInputRef = useRef(null);
  const scrollYRef = useRef(0);
  const keyboardHeightRef = useRef(0);
  const activeFieldRef = useRef(null);
  const scrollScheduleRef = useRef(null);
  const disbandRef = useRef(false);
  const insets = useSafeAreaInsets();

  const runScrollFieldIntoView = useCallback(() => {
    const inputRef = activeFieldRef.current;
    if (!inputRef?.current || !scrollViewRef.current) return;

    const kh = keyboardHeightRef.current > 0 ? keyboardHeightRef.current : 300;
    const screenH = Dimensions.get('window').height;
    const visibleBottom = screenH - kh - 8;
    const marginAboveKeyboard = 12;

    inputRef.current.measureInWindow((ix, iy, iw, ih) => {
      const inputBottom = iy + ih;
      const overflow = inputBottom - (visibleBottom - marginAboveKeyboard);
      if (overflow <= 2) return;

      const nextY = scrollYRef.current + overflow;
      scrollViewRef.current?.scrollTo({ y: Math.max(0, nextY), animated: true });
    });
  }, []);

  const scheduleScrollFieldIntoView = useCallback(() => {
    if (scrollScheduleRef.current) clearTimeout(scrollScheduleRef.current);
    scrollScheduleRef.current = setTimeout(() => {
      scrollScheduleRef.current = null;
      runScrollFieldIntoView();
    }, Platform.OS === 'ios' ? 90 : 160);
  }, [runScrollFieldIntoView]);

  useEffect(() => {
    if (!sessionId) return undefined;
    disbandRef.current = false;
    return subscribeToSession(sessionId, (data) => {
      setSessionSnap(data);
      if (isSessionDisbanded(data)) {
        requestDisbandNavigation(navigation, disbandRef);
        return;
      }
      // Bize Seç olmadıysa (kota/hata) iki taraf birlikte Filmler/Diziler moduna geçer (#20).
      const mode = data?.selectedMode;
      if ((mode === 'movie' || mode === 'tv') && !modeSwitchNavigatedRef.current) {
        modeSwitchNavigatedRef.current = true;
        setSessionParams({ mode, category: mode === 'tv' ? 'mixed' : 'popular' });
        navigation.replace('Match');
      }
    });
  }, [sessionId, navigation]);

  useEffect(() => {
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEv, (e) => {
      keyboardHeightRef.current = e.endCoordinates.height;
      if (currentStep === 0 || currentStep === 2) scheduleScrollFieldIntoView();
    });
    const hideSub = Keyboard.addListener(hideEv, () => {
      keyboardHeightRef.current = 0;
    });
    return () => {
      showSub.remove();
      hideSub.remove();
      if (scrollScheduleRef.current) clearTimeout(scrollScheduleRef.current);
    };
  }, [currentStep, scheduleScrollFieldIntoView]);

  const participants = sessionSnap?.participants;
  const curationResponses = sessionSnap?.curationResponses;
  // Havuzu host cihaz Cloudflare Worker'dan (Workers AI + TMDB) ister.
  const aiStatus = sessionSnap?.aiStatus ?? 'idle';

  useEffect(() => {
    if (!sessionId || aiReadyNavigatedRef.current) return;
    if (aiStatus !== 'ready') return;
    aiReadyNavigatedRef.current = true;
    setSessionParams({ ...merged, sessionId, username });
    navigation.replace('Match');
  }, [aiStatus, merged, navigation, sessionId, username]);

  const bothAnsweredForPool = allParticipantsHaveResponses(participants, curationResponses);
  const poolEmpty = !sessionSnap?.moviePool?.length;
  const isHost = !!userId && userId === participants?.[0];
  // staleTick yeniden hesaplatmak için: üretim takılma süresini geçince ekran kendini günceller.
  const generationStale = isAiGenerationStale(sessionSnap) && staleTick >= 0;

  // The claim never reached the server (e.g. offline), so the room itself still says 'idle'.
  const notStarted = startFailed && aiStatus === 'idle';

  useEffect(() => {
    if (aiStatus !== 'generating') return undefined;
    const staleAt = aiGenerationStaleAt(sessionSnap);
    if (staleAt == null) return undefined;
    const wait = Math.max(0, staleAt - Date.now()) + 500;
    const timer = setTimeout(() => setStaleTick((n) => n + 1), wait);
    return () => clearTimeout(timer);
  }, [aiStatus, sessionSnap]);

  const startGeneration = useCallback(() => {
    if (!sessionId || !userId) return;
    aiStartedRef.current = true;
    setStartFailed(false);
    generateAiPool(sessionId, userId, locale).catch(() => {
      aiStartedRef.current = false;
      setStartFailed(true);
    });
  }, [sessionId, userId, locale]);

  // Either phone starts the first generation, so it does not depend on the host staying (#14).
  // Only the host restarts a stalled one by itself; the partner gets a retry button.
  useEffect(() => {
    const canStart = aiStatus === 'idle' || generationStale;
    if (!canStart) {
      aiStartedRef.current = false;
      return;
    }
    if (aiStartedRef.current || notStarted) return;
    if (!bothAnsweredForPool || sessionSnap?.selectedMode !== 'ai' || !poolEmpty) return;
    if (generationStale && !isHost) return;
    startGeneration();
  }, [aiStatus, generationStale, notStarted, bothAnsweredForPool, poolEmpty, isHost, sessionSnap?.selectedMode, startGeneration]);

  const switchToMode = async (mode) => {
    if (!sessionId || switchingMode) return;
    setSwitchingMode(true);
    setSubmitError('');
    try {
      await setSessionSelectedMode(sessionId, mode);
    } catch (e) {
      setSubmitError(e?.message || t('curation_save_failed'));
    } finally {
      setSwitchingMode(false);
    }
  };

  const progress = (currentStep + 1) / STEPS;

  const toggleRedLine = (label) => {
    setRedLineSet((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  const buildPayload = () => ({
    moodPreset,
    moodText: moodText.trim(),
    energy: Math.round(energy),
    redLines: Array.from(redLineSet),
    redLinesText: redLinesText.trim(),
  });

  const goNext = () => {
    if (currentStep < STEPS - 1) setCurrentStep((s) => s + 1);
  };

  const handlePrimaryPress = async () => {
    if (currentStep < STEPS - 1) {
      goNext();
      return;
    }

    if (!sessionId || !userId) {
      setSubmitError('Oturum veya kullanıcı bilgisi eksik.');
      return;
    }

    setSubmitError('');
    setSubmitting(true);
    try {
      await updateCurationResponses(sessionId, userId, buildPayload());
      setWizardDone(true);
    } catch (e) {
      setSubmitError(e?.message || 'Kayıt başarısız.');
    } finally {
      setSubmitting(false);
    }
  };

  const canGoNextFromStep0 = moodPreset != null || moodText.trim().length > 0;
  const canFinishStep2 = redLineSet.size > 0 || redLinesText.trim().length > 0;

  // Ekrandan çıkıp geri dönen kullanıcı cevabını zaten göndermişse soruları tekrar görmesin (#14).
  const answered = wizardDone || Boolean(userId && curationResponses?.[userId]);

  const primaryDisabled =
    submitting ||
    answered ||
    (currentStep === 0 && !canGoNextFromStep0) ||
    (currentStep === 2 && !canFinishStep2);

  const bothAnswered = allParticipantsHaveResponses(participants, curationResponses);
  const partnerWaiting = answered && !bothAnswered;
  // error: retry allowed; failed: retries used up; limit: daily AI cap reached (Worker 429);
  // generationStale: the generating device left mid-run, anyone can take over (#14).
  const poolStopped = ['error', 'failed', 'limit'].includes(aiStatus) || generationStale || notStarted;
  const canRetry = aiStatus === 'error' || generationStale || notStarted;
  const poolGenerating = answered && bothAnswered && !poolStopped;
  const poolFailed = answered && bothAnswered && poolStopped;

  const scrollPaddingBottom = insets.bottom + 120;
  const progressWidthPercent = progress * 100;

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
            contentContainerStyle={[styles.scroll, { paddingBottom: scrollPaddingBottom }]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              scrollYRef.current = e.nativeEvent.contentOffset.y;
            }}
          >
            <AppText variant="kicker" style={styles.kickerTint}>
              {t('mode_ai_title')}
            </AppText>
            <AppText variant="screenTitle" style={styles.titleHero}>
              {username ? `${username}, ` : ''}Let&apos;s pick
            </AppText>

            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progressWidthPercent}%` }]} />
            </View>
            <AppText variant="caption" style={styles.stepMeta}>
              Adım {currentStep + 1} / {STEPS}
            </AppText>

            {currentStep === 0 ? (
              <View style={styles.card}>
                <AppText variant="section">Hangi dunyada kaybolmaya hazirsin?</AppText>
                <View style={styles.moodRow}>
                  {MOOD_PRESETS.map((m) => {
                    const active = moodPreset === m.key;
                    return (
                      <TouchableOpacity
                        key={m.key}
                        style={[styles.moodChip, active && styles.moodChipActive]}
                        onPress={() => setMoodPreset(m.key)}
                        activeOpacity={0.85}
                      >
                        <AppText variant="body" style={styles.moodEmoji}>
                          {m.emoji}
                        </AppText>
                        <AppText
                          variant="caption"
                          style={[styles.moodLabel, active && styles.moodLabelActive]}
                        >
                          {m.label}
                        </AppText>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <AppText variant="caption" style={styles.fieldLabel}>
                  Bugun ne izlemek istiyorsun?
                </AppText>
                <TextInput
                  ref={moodInputRef}
                  style={styles.textArea}
                  placeholder="Orn: Gerilimli ama cok karanlik olmayan bir bilim kurgu..."
                  placeholderTextColor={Colors.textSubtle}
                  value={moodText}
                  onChangeText={setMoodText}
                  onFocus={() => {
                    activeFieldRef.current = moodInputRef;
                    scheduleScrollFieldIntoView();
                  }}
                  multiline
                  textAlignVertical="top"
                />
              </View>
            ) : null}

            {currentStep === 1 ? (
              <View style={styles.card}>
                <AppText variant="section">Enerji seviyesi</AppText>
                <AppText variant="numeric" style={styles.energyValue}>
                  {Math.round(energy)}
                </AppText>
                <GradientEnergySlider value={energy} onValueChange={setEnergy} style={styles.sliderWrap} />
                <AppText variant="caption" style={styles.hint}>
                  0: çok sakin — 100: çok hareketli
                </AppText>
              </View>
            ) : null}

            {currentStep === 2 ? (
              <View style={styles.card}>
                <AppText variant="section">Kırmızı çizgiler</AppText>
                <AppText variant="body" style={styles.cardSubtitle}>
                  İstemeyeceğin temalar (çoklu seçim)
                </AppText>
                <View style={styles.chipWrap}>
                  {RED_LINE_CHIPS.map((label) => {
                    const on = redLineSet.has(label);
                    return (
                      <TouchableOpacity
                        key={label}
                        style={[styles.chip, on && styles.chipOn]}
                        onPress={() => toggleRedLine(label)}
                        activeOpacity={0.85}
                      >
                        <AppText variant="bodyStrong" style={[styles.chipText, on && styles.chipTextOn]}>
                          {label}
                        </AppText>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <AppText variant="caption" style={styles.fieldLabel}>
                  Ek not (isteğe bağlı)
                </AppText>
                <TextInput
                  ref={redLinesInputRef}
                  style={styles.textArea}
                  placeholder="Örn: jump scare istemiyorum..."
                  placeholderTextColor={Colors.textSubtle}
                  value={redLinesText}
                  onChangeText={setRedLinesText}
                  onFocus={() => {
                    activeFieldRef.current = redLinesInputRef;
                    scheduleScrollFieldIntoView();
                  }}
                  multiline
                  textAlignVertical="top"
                />
              </View>
            ) : null}

            {submitError ? <AppText variant="error" style={styles.error}>{submitError}</AppText> : null}

            {partnerWaiting ? (
              <View style={styles.banner}>
                <ActivityIndicator color={Colors.gold} />
                <AppText variant="bodyStrong" style={styles.bannerText}>
                  Partnerinin cevapları bekleniyor...
                </AppText>
              </View>
            ) : null}

            {poolGenerating ? (
              <View style={styles.banner}>
                <ActivityIndicator color={Colors.gold} />
                <AppText variant="bodyStrong" style={styles.bannerText}>
                  {t('curation_generating')}
                </AppText>
              </View>
            ) : null}

            {poolFailed ? (
              <>
                <AppText variant="error" style={styles.error}>
                  {aiStatus === 'limit'
                    ? t('curation_quota_reached')
                    : generationStale
                      ? t('curation_stalled')
                      : aiStatus === 'failed'
                        ? t('curation_failed_final')
                        : t('curation_failed')}
                </AppText>
                {canRetry ? (
                  <AppButton
                    title={t('curation_retry')}
                    onPress={startGeneration}
                    style={styles.primaryBtn}
                  />
                ) : null}
                {/* A room that never started generating cannot leave AI mode, only retry. */}
                {notStarted ? null : (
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

            <AppButton
              title={currentStep === STEPS - 1 ? 'Tamamla' : 'İleri'}
              onPress={handlePrimaryPress}
              loading={submitting}
              disabled={primaryDisabled}
              style={styles.primaryBtn}
            />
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
  kickerTint: {
    color: Colors.gold,
  },
  titleHero: {
    marginTop: 8,
    color: Colors.textPrimary,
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
  card: {
    marginTop: 22,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardSubtitle: {
    marginTop: 6,
    color: Colors.textMuted,
  },
  moodRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 16,
  },
  moodChip: {
    width: '30%',
    minWidth: 96,
    flexGrow: 1,
    backgroundColor: Colors.surface2,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  moodChipActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.surface2,
  },
  moodEmoji: {
    fontSize: 26,
    color: Colors.textPrimary,
  },
  moodLabel: {
    marginTop: 4,
    color: Colors.textSecondary,
  },
  moodLabelActive: {
    color: Colors.textPrimary,
  },
  fieldLabel: {
    marginTop: 16,
    color: Colors.textSecondary,
  },
  textArea: {
    marginTop: 8,
    minHeight: 88,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    color: Colors.textPrimary,
    fontSize: 15,
    borderWidth: 1,
    borderColor: Colors.border,
    textAlignVertical: 'top',
  },
  energyValue: {
    marginTop: 12,
  },
  sliderWrap: {
    marginTop: 4,
  },
  hint: {
    marginTop: 8,
    color: Colors.textSubtle,
    textAlign: 'center',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  chip: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: Colors.surface2,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipOn: {
    backgroundColor: Colors.surface2,
    borderColor: Colors.accent,
  },
  chipText: {
    color: Colors.textSecondary,
    fontSize: 14,
  },
  chipTextOn: {
    color: Colors.textPrimary,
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
  success: {
    marginTop: 14,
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
