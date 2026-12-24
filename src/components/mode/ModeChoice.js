import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Colors } from '../../constants/Colors';
import { SCREEN_MARGIN } from '../../constants/layout';
import { PLATFORMS } from '../../constants/platforms';
import { useI18n } from '../../hooks/useI18n';
import { DEFAULT_REGION } from '../../services/deviceRegion';
import { AlertStrip } from '../common/AlertStrip';
import { AppText } from '../common/AppText';
import { TicketRow } from '../ticket/TicketRow';

const MODES = ['ai', 'movie', 'tv', 'cinema'];

export function ModeChoice({
  region = DEFAULT_REGION,
  platforms,
  pressedMode,
  error,
  onSelectMode,
  onTogglePlatform,
}) {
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

      <View style={styles.modes}>
        {MODES.map((mode) => (
          <TicketRow
            key={mode}
            title={t(`mode_${mode}_title`)}
            hint={t(`mode_${mode}_subtitle`)}
            selected={pressedMode === mode}
            onPress={() => onSelectMode(mode)}
            minHeight={104}
            titleSize={32}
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
  modes: { marginTop: 22, gap: 12 },
});
