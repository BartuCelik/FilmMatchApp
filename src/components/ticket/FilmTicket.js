import React from 'react';
import { StyleSheet, View } from 'react-native';
import { TicketPaper } from './TicketPaper';

const INSET = 9;

/** A small film ticket without words. */
export function FilmTicket({ width, height, palette, style }) {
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
