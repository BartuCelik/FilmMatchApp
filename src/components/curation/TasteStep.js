import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { AppText } from '../common/AppText';
import { Colors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import { curationStyles } from './curationStyles';

const TASTES = [
  { key: 'popular', emoji: '🍿' },
  { key: 'mixed', emoji: '🎬' },
  { key: 'arthouse', emoji: '🎨' },
];

export function TasteStep({ answers, onChange }) {
  const { t } = useI18n();
  return (
    <View style={curationStyles.card}>
      <AppText variant="section">{t('curation_taste_question')}</AppText>
      <View style={styles.list}>
        {TASTES.map(({ key, emoji }) => {
          const active = answers.taste === key;
          return (
            <TouchableOpacity
              key={key}
              style={[styles.row, active && curationStyles.optionActive]}
              onPress={() => onChange({ taste: key })}
              activeOpacity={0.85}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
            >
              <AppText variant="body" style={curationStyles.optionEmoji}>
                {emoji}
              </AppText>
              <View style={styles.meta}>
                <AppText
                  variant="bodyStrong"
                  style={[curationStyles.optionLabel, active && curationStyles.optionLabelActive]}
                >
                  {t(`curation_taste_${key}`)}
                </AppText>
                <AppText variant="caption" style={styles.hint}>
                  {t(`curation_taste_${key}_hint`)}
                </AppText>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    marginTop: 16,
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.surface2,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  meta: {
    flex: 1,
  },
  hint: {
    marginTop: 2,
    color: Colors.textSubtle,
  },
});
