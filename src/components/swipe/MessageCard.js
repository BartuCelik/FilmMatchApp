import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Colors, Fonts } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';

/** Takes the place of the deck when there is nothing to swipe. */
export function MessageCard({ message, onRetry, style }) {
  const { t } = useI18n();
  return (
    <View style={[style, styles.card]}>
      <Text style={styles.message}>{message}</Text>
      {onRetry ? (
        <TouchableOpacity
          onPress={onRetry}
          activeOpacity={0.85}
          accessibilityRole="button"
          style={styles.button}
        >
          <Text style={styles.buttonText}>{t('common_retry')}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  message: {
    color: Colors.textPrimary,
    fontSize: 24,
    fontFamily: Fonts.display,
    textAlign: 'center',
  },
  button: {
    marginTop: 20,
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: Colors.accent,
  },
  buttonText: { color: Colors.onAccent, fontSize: 16, fontWeight: '700' },
});
