import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Colors } from '../../constants/Colors';

/** `value` runs from 0 to 1. */
export function ProgressBar({ value }: { value: number }) {
  const progress = useSharedValue(value);
  useEffect(() => {
    progress.set(withTiming(value, { duration: 420 }));
  }, [progress, value]);
  const fill = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, fill]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 5, borderRadius: 3, backgroundColor: Colors.track, overflow: 'hidden' },
  fill: { height: 5, borderRadius: 3, backgroundColor: Colors.accent },
});
