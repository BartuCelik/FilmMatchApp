import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import type { FilmPalette } from '../../constants/Colors';
import { TicketPaper } from './TicketPaper';

const INSET = 9;

interface Props {
  width: number;
  height: number;
  palette: FilmPalette;
  style?: StyleProp<ViewStyle>;
}

/** A small film ticket without words. */
export function FilmTicket({ width, height, palette, style }: Props) {
  const tearY = height * 0.76;
  return (
    <View style={[{ width, height }, style]}>
      <TicketPaper
        width={width}
        height={height}
        radius={14}
        notchY={tearY}
        tearY={tearY}
        color={palette.paper}
      />
      <View
        style={[
          styles.poster,
          {
            height: tearY - 2 * INSET,
            backgroundImage: `linear-gradient(150deg, ${palette.g1}, ${palette.g2})`,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  poster: { position: 'absolute', left: INSET, right: INSET, top: INSET, borderRadius: 6 },
});
