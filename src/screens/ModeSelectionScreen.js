import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '../components/common/AppText';
import { IconSquare } from '../components/common/IconSquare';
import { SurfaceCard } from '../components/common/SurfaceCard';
import { WedgeBackground } from '../components/common/WedgeBackground';
import { getAvatarEmoji } from '../constants/avatars';
import { Colors } from '../constants/Colors';
import { PLATFORMS } from '../constants/platforms';
import { useI18n } from '../hooks/useI18n';
import { useLiveSession } from '../hooks/useLiveSession';
import { errorKey } from '../services/errors';
import { setSessionPlatform, setSessionSelectedMode } from '../services/sessionService';
import { setSessionParams, useSessionParams } from '../store/sessionStore';

const MODE_OPTIONS = [
  { key: 'ai', icon: '🍿', titleKey: 'mode_ai_title', subtitleKey: 'mode_ai_subtitle' },
  { key: 'movie', icon: '🎬', titleKey: 'mode_movie_title', subtitleKey: 'mode_movie_subtitle' },
  { key: 'tv', icon: '📺', titleKey: 'mode_tv_title', subtitleKey: 'mode_tv_subtitle' },
  { key: 'cinema', icon: '🎟️', titleKey: 'mode_cinema_title', subtitleKey: 'mode_cinema_subtitle' },
];

export default function ModeSelectionScreen({ navigation }) {
  const { t } = useI18n();
  const { sessionId, code } = useSessionParams();
  const { session } = useLiveSession(navigation, sessionId);
  const [selectedKey, setSelectedKey] = useState(null);
  const [syncError, setSyncError] = useState('');

  const participants = session?.participants ?? [];
  const isPartnerReady = participants.length === 2;
  // An ended room keeps its mode, but must lead home instead.
  const selectedMode = session?.sessionStatus === 'completed' ? null : session?.selectedMode;

  useEffect(() => {
    if (!selectedMode) return;
    setSessionParams({ mode: selectedMode });
    navigation.replace(selectedMode === 'ai' ? 'AiCurationQuestions' : 'Match');
  }, [selectedMode, navigation]);

  const handleModeSelect = async (modeKey) => {
    setSelectedKey(modeKey);
    setSyncError('');
    try {
      await setSessionSelectedMode(sessionId, modeKey);
    } catch (e) {
      setSyncError(t(errorKey(e, 'mode_save_failed')));
    }
  };

  const chosenPlatforms = session?.platforms ?? [];
  const togglePlatform = async (id) => {
    setSyncError('');
    try {
      await setSessionPlatform(sessionId, id, !chosenPlatforms.includes(id));
    } catch {
      setSyncError(t('mode_platforms_failed'));
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <WedgeBackground shape="list" />
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.partnerStrip}>
            {participants.map((uid) => (
              <View key={uid} style={styles.partnerAvatarWrap}>
                <View style={styles.partnerAvatarRing}>
                  <AppText variant="body" style={styles.partnerAvatarEmoji}>
                    {getAvatarEmoji(session.avatars?.[uid])}
                  </AppText>
                </View>
              </View>
            ))}
          </View>

          <View style={styles.tipCard}>
            <AppText variant="bodyStrong" style={styles.tipText}>
              {t('mode_one_choice_enough')}
            </AppText>
          </View>

          <AppText variant="title" style={styles.title}>
            {t('mode_select_title')}
          </AppText>
          <AppText variant="body" style={styles.description}>
            {t('mode_select_subtitle')}
          </AppText>

          {!isPartnerReady ? (
            <AppText variant="bodyStrong" style={styles.waitingText}>
              {t('mode_waiting_partner')}
              {code}
            </AppText>
          ) : null}

          <AppText variant="bodyStrong" style={styles.platformsTitle}>
            {t('mode_platforms_title')}
          </AppText>
          <AppText variant="caption" style={styles.platformsHint}>
            {t('mode_platforms_hint')}
          </AppText>
          <View style={styles.platforms}>
            {PLATFORMS.map(({ id, name }) => {
              const chosen = chosenPlatforms.includes(id);
              return (
                <TouchableOpacity
                  key={id}
                  style={[styles.platform, chosen && styles.platformChosen]}
                  onPress={() => togglePlatform(id)}
                  disabled={!session}
                  activeOpacity={0.85}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: chosen }}
                >
                  <AppText
                    variant="caption"
                    style={[styles.platformText, chosen && styles.platformTextChosen]}
                  >
                    {name}
                  </AppText>
                </TouchableOpacity>
              );
            })}
          </View>

          {syncError ? (
            <AppText variant="error" style={styles.errorText}>
              {syncError}
            </AppText>
          ) : null}

          <View style={styles.options}>
            {MODE_OPTIONS.map((modeOption) => (
              <TouchableOpacity
                key={modeOption.key}
                onPress={() => handleModeSelect(modeOption.key)}
                disabled={!isPartnerReady}
                activeOpacity={0.9}
                style={!isPartnerReady && styles.modeCardDisabled}
              >
                <SurfaceCard selected={selectedKey === modeOption.key} style={styles.modeCard}>
                  <IconSquare
                    variant={selectedKey === modeOption.key ? 'accent' : 'surface'}
                    size={48}
                  >
                    <AppText variant="body" style={styles.modeIcon}>
                      {modeOption.icon}
                    </AppText>
                  </IconSquare>
                  <View style={styles.modeText}>
                    <AppText variant="section" style={styles.modeTitle}>
                      {t(modeOption.titleKey)}
                    </AppText>
                    <AppText variant="body" style={styles.modeSubtitle}>
                      {t(modeOption.subtitleKey)}
                    </AppText>
                  </View>
                </SurfaceCard>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  keyboard: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 32,
  },
  partnerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    marginBottom: 16,
  },
  partnerAvatarWrap: {
    alignItems: 'center',
  },
  partnerAvatarRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 2,
    borderColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 4,
  },
  partnerAvatarEmoji: {
    fontSize: 30,
    color: Colors.textPrimary,
  },
  tipCard: {
    marginBottom: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 3,
  },
  tipText: {
    textAlign: 'center',
    color: Colors.textPrimary,
    fontSize: 14,
    lineHeight: 20,
  },
  title: {
    color: Colors.textPrimary,
  },
  description: {
    marginTop: 8,
    color: Colors.textSecondary,
  },
  waitingText: {
    marginTop: 20,
    color: Colors.textPrimary,
  },
  errorText: {
    marginTop: 12,
  },
  platformsTitle: {
    marginTop: 24,
    color: Colors.textPrimary,
  },
  platformsHint: {
    marginTop: 4,
    color: Colors.textMuted,
  },
  platforms: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  platform: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface2,
  },
  platformChosen: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentDeep,
  },
  platformText: {
    color: Colors.textSecondary,
  },
  platformTextChosen: {
    color: Colors.textPrimary,
  },
  options: {
    marginTop: 24,
    gap: 14,
  },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 18,
    paddingHorizontal: 16,
  },
  modeIcon: {
    fontSize: 24,
  },
  modeText: {
    flex: 1,
  },
  modeCardDisabled: {
    opacity: 0.4,
  },
  modeTitle: {
    color: Colors.textPrimary,
  },
  modeSubtitle: {
    marginTop: 4,
    color: Colors.textSecondary,
  },
});
