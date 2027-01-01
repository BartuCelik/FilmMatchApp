import { StyleSheet } from 'react-native';

/** Height of the part below the perforation, on both sides of a card. */
export const STUB_HEIGHT = 138;

/** Styles shared by the two sides of a card. */
export const cardStyles = StyleSheet.create({
  flip: {
    position: 'absolute',
    right: 20,
    top: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
