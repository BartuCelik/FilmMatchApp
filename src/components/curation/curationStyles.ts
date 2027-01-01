import { StyleSheet } from 'react-native';
import { Colors, Fonts } from '../../constants/Colors';

/** Styles shared by the question steps. */
export const curationStyles = StyleSheet.create({
  hint: { marginTop: 10 },
  // Two options per row; the height follows the longer translation.
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20 },
  gridItem: { flexBasis: '45%', flexGrow: 1 },
  field: {
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: Colors.field,
    color: Colors.text,
    fontFamily: Fonts.medium,
    fontSize: 16,
  },
});
