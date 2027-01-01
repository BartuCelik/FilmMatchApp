import React from 'react';
import { StyleSheet, Text } from 'react-native';
import type { TextProps } from 'react-native';
import { Colors, Fonts } from '../../constants/Colors';

// Every weight is a font file of its own, so no style may set fontWeight: Android would fake it.
const VARIANTS = StyleSheet.create({
  display: { fontFamily: Fonts.bold, fontSize: 44, lineHeight: 47, letterSpacing: -0.8 },
  title: { fontFamily: Fonts.bold, fontSize: 38, lineHeight: 42, letterSpacing: -0.7 },
  question: { fontFamily: Fonts.bold, fontSize: 34, lineHeight: 38, letterSpacing: -0.6 },
  body: { fontFamily: Fonts.medium, fontSize: 17, lineHeight: 24 },
  strong: { fontFamily: Fonts.semibold, fontSize: 16, lineHeight: 22 },
  button: { fontFamily: Fonts.bold, fontSize: 18, lineHeight: 23, textAlign: 'center' },
  caption: { fontFamily: Fonts.medium, fontSize: 13, lineHeight: 18 },
  ticket: { fontFamily: Fonts.ticket, fontSize: 40, lineHeight: 42 },
});

interface Props extends TextProps {
  variant?: keyof typeof VARIANTS;
}

export function AppText({ variant = 'body', style, children, ...rest }: Props) {
  return (
    // Tickets have a fixed height, so their lettering grows only a little with the system setting.
    <Text
      maxFontSizeMultiplier={variant === 'ticket' ? 1.1 : undefined}
      style={[styles.text, VARIANTS[variant], style]}
      {...rest}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({ text: { color: Colors.text } });
