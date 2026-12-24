import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated from 'react-native-reanimated';
import { Colors } from '../../constants/Colors';
import { AppText } from './AppText';
import { usePressBounce } from './usePressBounce';

/** `variant` is 'primary' (white) or 'secondary' (glass). `fill` is drawn between both. */
export function AppButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  variant = 'primary',
  fill = null,
  style,
}) {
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
