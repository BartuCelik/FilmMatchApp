import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Colors } from '../../constants/Colors';
import { SCREEN_MARGIN } from '../../constants/layout';
import { PLATFORMS } from '../../constants/platforms';
import { useI18n } from '../../hooks/useI18n';
import type { SessionMode } from '../../models/session';
import { DEFAULT_REGION } from '../../services/deviceRegion';
import { AlertStrip } from '../common/AlertStrip';
import { AppText } from '../common/AppText';
import { TicketRow } from '../ticket/TicketRow';
import { FeaturedTicket } from './FeaturedTicket';

const OTHER_MODES = ['movie', 'tv', 'cinema'] as const;

interface Props {
  region?: string;
  platforms: number[];
  /** Shown as chosen until the room has it. */
  pressedMode: SessionMode | null;
  error: string;
  onSelectMode: (mode: SessionMode) => void;
  onTogglePlatform: (id: number) => void;
}

export function ModeChoice({
  region = DEFAULT_REGION,
  platforms,
  pressedMode,
  error,
  onSelectMode,
  onTogglePlatform,
}: Props) {
  const { t } = useI18n();
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <AppText variant="title" accessibilityRole="header">
        {t('mode_title')}
      </AppText>
      <AppText style={styles.hint}>{t('mode_one_choice_enough')}</AppText>

      <AppText variant="strong" style={styles.platformsTitle}>
        {t('mode_platforms_title')}
      </AppText>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.platforms}
        contentContainerStyle={styles.platformsContent}
      >
        {PLATFORMS.filter((platform) => !platform.region || platform.region === region).map(
          ({ id, name }) => {
            const chosen = platforms.includes(id);
            return (
              <Pressable
                key={id}
                style={[styles.platform, chosen && styles.platformChosen]}
                onPress={() => onTogglePlatform(id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: chosen }}
              >
                <AppText variant="strong" style={chosen && styles.platformTextChosen}>
                  {name}
                </AppText>
              </Pressable>
            );
          },
        )}
      </ScrollView>
      <AppText variant="caption" style={styles.source}>
        {t('swipe_source')}
      </AppText>
      {error ? <AlertStrip message={error} style={styles.error} /> : null}

      <View style={styles.featured}>
        <FeaturedTicket
          title={t('mode_ai_title')}
          hint={t('mode_ai_subtitle')}
          selected={pressedMode === 'ai'}
          onPress={() => onSelectMode('ai')}
        />
      </View>
      <View style={styles.modes}>
        {OTHER_MODES.map((mode) => (
          <TicketRow
            key={mode}
            title={t(`mode_${mode}_title`)}
            hint={t(`mode_${mode}_subtitle`)}
            selected={pressedMode === mode}
            onPress={() => onSelectMode(mode)}
            minHeight={76}
            titleSize={24}
            withArrow
          />
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: SCREEN_MARGIN, paddingTop: 16, paddingBottom: 16 },
  hint: { marginTop: 10 },
  platformsTitle: { marginTop: 22 },
  // The row reaches both edges of the screen, so the last chip is visibly cut off.
  platforms: { marginTop: 10, marginHorizontal: -SCREEN_MARGIN },
  platformsContent: { paddingHorizontal: SCREEN_MARGIN, gap: 8 },
  platform: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    justifyContent: 'center',
    backgroundColor: Colors.glass,
  },
  platformChosen: { backgroundColor: Colors.accent },
  platformTextChosen: { color: Colors.ink },
  source: { marginTop: 8 },
  error: { marginTop: 16 },
  featured: { marginTop: 28 },
  modes: { marginTop: 28, gap: 10 },
});
