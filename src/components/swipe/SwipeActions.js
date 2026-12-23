import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';

function ActionButton({ label, onPress, style, children }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [style, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

export function SwipeActions({ onSwipe, onShowDetails }) {
  const { t } = useI18n();
  return (
    <View style={styles.row}>
      <ActionButton
        label={t('swipe_dislike')}
        onPress={() => onSwipe('left')}
        style={styles.sideButton}
      >
        <Ionicons name="close" size={28} color={Colors.textPrimary} />
      </ActionButton>
      <ActionButton label={t('swipe_details')} onPress={onShowDetails} style={styles.sideButton}>
        <Ionicons name="eye-outline" size={24} color={Colors.textPrimary} />
      </ActionButton>
      <ActionButton
        label={t('swipe_like')}
        onPress={() => onSwipe('right')}
        style={styles.likeButton}
      >
        <LinearGradient
          colors={[Colors.accent, Colors.accentDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.likeFill}
        >
          <Ionicons name="heart" size={28} color={Colors.onAccent} />
        </LinearGradient>
      </ActionButton>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    marginTop: 20,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
  },
  pressed: { opacity: 0.85 },
  sideButton: {
    width: 54,
    height: 54,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 1,
    shadowRadius: 10,
    elevation: 6,
  },
  likeButton: {
    width: 62,
    height: 62,
    borderRadius: 18,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 8,
  },
  likeFill: { flex: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
