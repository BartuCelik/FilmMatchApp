import React from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Colors } from '../../constants/Colors';
import { Perforation } from './Perforation';
import { ticketPath } from './ticketPath';
import type { TicketShape } from './ticketPath';

const PERFORATION_INSET = 21;

interface Props extends TicketShape {
  color: string;
  tearY?: number;
}

/** The paper behind the content of a ticket. `tearY` draws the perforation at that height. */
export function TicketPaper({ width, height, color, tearY, ...shape }: Props) {
  return (
    <Svg width={width} height={height} style={styles.paper}>
      <Path d={ticketPath({ width, height, ...shape })} fill={color} />
      {tearY != null ? (
        <Perforation
          x1={PERFORATION_INSET}
          x2={width - PERFORATION_INSET}
          y1={tearY}
          y2={tearY}
          color={Colors.ink}
        />
      ) : null}
    </Svg>
  );
}

const styles = StyleSheet.create({
  paper: { position: 'absolute', left: 0, top: 0, pointerEvents: 'none' },
});
