const NOTCH = 12;
const HOLE = 5;
const HOLE_STEP = 16;

export interface Size {
  width: number;
  height: number;
}

export interface TicketShape extends Size {
  radius?: number;
  notchY?: number;
  tornTop?: boolean;
  tornBottom?: boolean;
}

export interface HalfTicketShape extends Size {
  side: 'left' | 'right';
  radius: number;
  holes: boolean;
}

/**
 * SVG path of a ticket. `notchY` cuts a half circle into both sides. A torn top or bottom edge has
 * a quarter of that notch in each corner instead of a round corner.
 */
export function ticketPath({
  width: w,
  height: h,
  radius = 16,
  notchY,
  tornTop,
  tornBottom,
}: TicketShape) {
  const t = tornTop ? NOTCH : radius;
  const b = tornBottom ? NOTCH : radius;
  // Sweep 1 rounds a corner outwards, 0 bites it out.
  const top = tornTop ? 0 : 1;
  const bottom = tornBottom ? 0 : 1;
  const hasNotch = notchY != null;
  const notch = `A${NOTCH} ${NOTCH} 0 0 0`;
  return [
    `M${t} 0H${w - t}A${t} ${t} 0 0 ${top} ${w} ${t}`,
    hasNotch ? `V${notchY - NOTCH}${notch} ${w} ${notchY + NOTCH}` : '',
    `V${h - b}A${b} ${b} 0 0 ${bottom} ${w - b} ${h}`,
    `H${b}A${b} ${b} 0 0 ${bottom} 0 ${h - b}`,
    hasNotch ? `V${notchY + NOTCH}${notch} 0 ${notchY - NOTCH}` : '',
    `V${t}A${t} ${t} 0 0 ${top} ${t} 0Z`,
  ].join('');
}

/** Length of the outline of a ticket with round corners and a notch in both sides. */
export const ticketLength = ({ width, height, radius }: Size & { radius: number }) =>
  2 * (width + height) - 8 * radius + 2 * Math.PI * radius + 2 * (Math.PI - 2) * NOTCH;

/** Half of a ticket torn down the middle: round outer corners, half holes along the torn edge. */
export function halfTicketPath({ width: w, height: h, side, radius: r, holes }: HalfTicketShape) {
  const left = side === 'left';
  const x = (value: number) => (left ? value : w - value);
  const outwards = left ? 1 : 0;
  let tornEdge = '';
  for (let y = HOLE_STEP / 2; holes && y + HOLE <= h; y += HOLE_STEP) {
    tornEdge += `V${y - HOLE}A${HOLE} ${HOLE} 0 0 ${1 - outwards} ${x(w)} ${y + HOLE}`;
  }
  return [
    `M${x(r)} 0H${x(w)}${tornEdge}V${h}H${x(r)}`,
    `A${r} ${r} 0 0 ${outwards} ${x(0)} ${h - r}V${r}`,
    `A${r} ${r} 0 0 ${outwards} ${x(r)} 0Z`,
  ].join('');
}
