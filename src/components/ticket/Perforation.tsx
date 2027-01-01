import React from 'react';
import { Line } from 'react-native-svg';
import type { LineProps } from 'react-native-svg';

/** The dotted line a ticket is torn along; drawn inside an Svg. */
export function Perforation({ color, ...position }: LineProps) {
  return (
    <Line
      {...position}
      stroke={color}
      strokeWidth={3}
      strokeLinecap="round"
      strokeDasharray="0.1 7"
    />
  );
}
