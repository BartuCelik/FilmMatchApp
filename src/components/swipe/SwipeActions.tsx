import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import { Colors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import type { SwipeDirection } from '../../models/vote';
import { AppButton } from '../common/AppButton';

const FULL_AT = 130;

interface DragFillProps {
  drag: SharedValue<number>;
  /** 1 for right, -1 for left. */
  sign: 1 | -1;
  style: StyleProp<ViewStyle>;
}

/** Fills a button while the card is dragged towards it. */
function DragFill({ drag, sign, style }: DragFillProps) {
  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.min(1, Math.max(0, (sign * drag.get()) / FULL_AT)) }],
  }));
  return <Animated.View style={[StyleSheet.absoluteFill, style, fill]} />;
}

interface Props {
  drag: SharedValue<number>;
  onSwipe: (direction: SwipeDirection) => void;
}

export function SwipeActions({ drag, onSwipe }: Props) {
  const { t } = useI18n();
  return (
    <View style={styles.row}>
      <AppButton
        title={t('swipe_dislike')}
        variant="secondary"
        onPress={() => onSwipe('left')}
        fill={<DragFill drag={drag} sign={-1} style={styles.pass} />}
        style={styles.button}
      />
      <AppButton
        title={t('swipe_like')}
        onPress={() => onSwipe('right')}
        fill={<DragFill drag={drag} sign={1} style={styles.like} />}
        style={styles.button}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, marginTop: 20, marginBottom: 12 },
  button: { flex: 1 },
  pass: { backgroundColor: Colors.room, transformOrigin: 'right' },
  like: { backgroundColor: Colors.accent, transformOrigin: 'left' },
});
