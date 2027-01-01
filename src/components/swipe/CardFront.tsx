import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';
import type { AnimatedStyle } from 'react-native-reanimated';
import { Colors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import type { Film } from '../../models/film';
import { AppText } from '../common/AppText';
import { TicketPaper } from '../ticket/TicketPaper';
import { cardStyles, STUB_HEIGHT } from './cardStyles';
import { Poster } from './Poster';

const INSET = 12;

interface Props {
  movie: Film;
  meta: string;
  paper: string;
  width: number;
  height: number;
  stubStyle: StyleProp<AnimatedStyle<ViewStyle>>;
  onPress: () => void;
}

/** Poster above the perforation, title on the stub; `stubStyle` tears the stub off. */
export function CardFront({ movie, meta, paper, width, height, stubStyle, onPress }: Props) {
  const { t } = useI18n();
  const posterPart = height - STUB_HEIGHT;
  return (
    <Pressable
      style={StyleSheet.absoluteFill}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[movie.title, meta].filter(Boolean).join('. ')}
      accessibilityHint={t('swipe_flip_hint')}
    >
      <TicketPaper width={width} height={posterPart} color={paper} tornBottom />
      <Poster movie={movie} style={[styles.poster, { height: posterPart - 2 * INSET }]} />
      <View style={[cardStyles.flip, { backgroundColor: paper }]}>
        <Ionicons name="sync" size={22} color={Colors.ink} />
      </View>
      <Animated.View style={[styles.stub, { top: posterPart }, stubStyle]}>
        <TicketPaper width={width} height={STUB_HEIGHT} color={paper} tornTop tearY={1.5} />
        <AppText
          variant="ticket"
          style={styles.title}
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {movie.title}
        </AppText>
        <AppText variant="strong" style={styles.meta} numberOfLines={1} maxFontSizeMultiplier={1.1}>
          {meta}
        </AppText>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  poster: { position: 'absolute', left: INSET, right: INSET, top: INSET, borderRadius: 7 },
  stub: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: STUB_HEIGHT,
    paddingHorizontal: 22,
    paddingTop: 14,
  },
  title: { color: Colors.ink },
  meta: { marginTop: 4, color: Colors.ink },
});
