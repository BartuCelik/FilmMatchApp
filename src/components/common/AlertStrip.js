import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../../constants/Colors';
import { AppText } from './AppText';

/** Errors and the lost connection. */
export function AlertStrip({ message, style }) {
  return (
    <View style={[styles.strip, style]} accessibilityRole="alert">
      <AppText variant="strong" style={styles.text}>
        {message}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    backgroundColor: Colors.alert,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  text: { color: Colors.ink },
});
