import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { LayoutRectangle, StyleProp, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg from 'react-native-svg';
import Animated from 'react-native-reanimated';
import { Colors } from '../../constants/Colors';
import { AppText } from '../common/AppText';
import { usePressBounce } from '../common/usePressBounce';
import { Perforation } from './Perforation';
import { TicketPaper } from './TicketPaper';

const ARROW_STUB = 64;

interface Props {
  title: string;
  hint?: string;
  role?: 'button' | 'radio' | 'checkbox';
  selected?: boolean;
  onPress: () => void;
  minHeight?: number;
  titleSize?: number;
  withArrow?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** A choice drawn as a ticket. */
export function TicketRow({
  title,
  hint,
  role = 'button',
  selected = false,
  onPress,
  minHeight = 66,
  titleSize = 22,
  withArrow = false,
  style,
}: Props) {
  const [size, setSize] = useState<LayoutRectangle | null>(null);
  const { bounceStyle, bounce } = usePressBounce();
  const color = selected ? Colors.ink : Colors.text;

  return (
    <Animated.View style={[style, bounceStyle]}>
      <Pressable
        onPress={() => {
          bounce();
          onPress();
        }}
        onLayout={(e) => setSize(e.nativeEvent.layout)}
        accessibilityRole={role}
        accessibilityState={role === 'checkbox' ? { checked: selected } : { selected }}
        style={[styles.row, { minHeight }, withArrow && styles.rowWithArrow]}
      >
        {size ? (
          <TicketPaper
            width={size.width}
            height={size.height}
            radius={14}
            notchY={size.height / 2}
            color={selected ? Colors.accent : Colors.glass}
          />
        ) : null}
        <View style={styles.words}>
          <AppText
            variant="ticket"
            style={{ color, fontSize: titleSize, lineHeight: titleSize * 1.1 }}
          >
            {title}
          </AppText>
          {hint ? (
            <AppText variant="body" style={[styles.hint, { color }]}>
              {hint}
            </AppText>
          ) : null}
        </View>
        {selected ? (
          <Ionicons name="checkmark-sharp" size={18} color={color} style={styles.check} />
        ) : null}
        {withArrow ? (
          <View style={styles.arrow}>
            {size ? (
              <Svg width={4} height={size.height} style={styles.arrowEdge}>
                <Perforation x1={2} x2={2} y1={16} y2={size.height - 14} color={Colors.outline} />
              </Svg>
            ) : null}
            <Ionicons name="chevron-forward" size={24} color={color} />
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  rowWithArrow: { paddingRight: ARROW_STUB + 16 },
  // In the corner, so choosing a ticket does not wrap its words again.
  check: { position: 'absolute', top: 6, right: 8 },
  words: { flex: 1 },
  hint: { marginTop: 5, fontSize: 16, lineHeight: 21 },
  arrow: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: ARROW_STUB,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowEdge: { position: 'absolute', left: 0, top: 0 },
});
