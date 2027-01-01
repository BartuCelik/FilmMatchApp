import React, { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { ClipPath, Defs, G, Image, Path } from 'react-native-svg';
import { Colors } from '../../constants/Colors';
import { AppText } from '../common/AppText';
import { halfTicketPath } from './ticketPath';
import type { HalfTicketShape } from './ticketPath';

const POSTER_INSET = 12;
const POSTER_BOTTOM = 72;

interface Props extends Pick<HalfTicketShape, 'side' | 'width' | 'height'> {
  color?: string;
  label: string;
  poster?: string | null;
  fontSize: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * One person's half of a ticket. With a `poster` the two halves show one picture between them;
 * without a `color` only the dotted outline of a missing half is drawn.
 */
export function TicketHalf({ side, width, height, color, label, poster, fontSize, style }: Props) {
  const clipId = `half-${useId()}`;
  const path = halfTicketPath({ width, height, side, radius: 14, holes: Boolean(color) });
  return (
    <View style={[styles.half, { width, height }, style]}>
      <Svg width={width} height={height} style={styles.paper}>
        {color ? (
          <Path d={path} fill={color} />
        ) : (
          <Path
            d={path}
            fill="none"
            stroke={Colors.outline}
            strokeWidth={3}
            strokeLinecap="round"
            strokeDasharray="0.1 8"
          />
        )}
        {poster ? (
          <>
            <Defs>
              <ClipPath id={clipId}>
                <Path d={path} />
              </ClipPath>
            </Defs>
            <G clipPath={`url(#${clipId})`}>
              <Image
                href={{ uri: poster }}
                x={side === 'left' ? POSTER_INSET : POSTER_INSET - width}
                y={POSTER_INSET}
                width={2 * (width - POSTER_INSET)}
                height={height - POSTER_INSET - POSTER_BOTTOM}
                preserveAspectRatio="xMidYMid slice"
              />
            </G>
          </>
        ) : null}
      </Svg>
      <AppText
        variant="ticket"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[
          styles.label,
          { fontSize, lineHeight: fontSize * 1.15, color: color ? Colors.ink : Colors.text },
          poster && styles.labelBelowPoster,
        ]}
      >
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  half: { justifyContent: 'center' },
  paper: { position: 'absolute', left: 0, top: 0 },
  label: { textAlign: 'center', paddingHorizontal: 10 },
  labelBelowPoster: { position: 'absolute', left: 0, right: 0, bottom: 17 },
});
