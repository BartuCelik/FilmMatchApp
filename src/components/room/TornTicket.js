import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../../constants/Colors';
import { TicketHalf } from '../ticket/TicketHalf';
import { usePeople } from './People';

const HALF = { width: 120, height: 190, fontSize: 30 };

/** The two halves of the room's ticket. `missing` is the half that is not there: 'host'|'guest'. */
export function TornTicket({ isHost, missing, style }) {
  const people = usePeople(isHost);
  return (
    <View style={[styles.row, style]} accessibilityElementsHidden aria-hidden>
      <TicketHalf
        {...HALF}
        side="left"
        color={missing === 'host' ? undefined : Colors.personA}
        label={missing === 'host' ? '?' : people.host}
        style={styles.left}
      />
      <TicketHalf
        {...HALF}
        side="right"
        color={missing === 'guest' ? undefined : Colors.personB}
        label={missing === 'guest' ? '?' : people.guest}
        style={styles.right}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 14 },
  left: { transform: [{ rotate: '-5deg' }] },
  right: { transform: [{ rotate: '5deg' }] },
});
