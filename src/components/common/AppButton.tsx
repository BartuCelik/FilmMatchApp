import React from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated from 'react-native-reanimated';
import { Colors } from '../../constants/Colors';
import { AppText } from './AppText';
import { usePressBounce } from './usePressBounce';

interface Props {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** Primary is white, secondary is glass. */
  variant?: 'primary' | 'secondary';
  /** Drawn between the button and its title. */
  fill?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function AppButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  variant = 'primary',
  fill = null,
  style,
}: Props) {
  const { bounceStyle, bounce } = usePressBounce();
  const blocked = loading || disabled;
  const textColor = variant === 'primary' ? Colors.ink : Colors.text;

  const handlePress = () => {
    bounce();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onPress();
  };

  return (
    <Animated.View style={[style, bounceStyle]}>
      <Pressable
        style={[styles.base, styles[variant], blocked && styles.blocked]}
        onPress={handlePress}
        disabled={blocked}
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ disabled: blocked, busy: loading }}
      >
        {fill}
        {loading ? (
          <ActivityIndicator color={textColor} />
        ) : (
          <AppText variant="button" style={{ color: textColor }}>
            {title}
          </AppText>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 60,
    borderRadius: 30,
    paddingHorizontal: 18,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  primary: { backgroundColor: Colors.text },
  secondary: { backgroundColor: Colors.glass },
  blocked: { opacity: 0.45 },
});
