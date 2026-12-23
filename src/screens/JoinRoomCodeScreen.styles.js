import { StyleSheet } from 'react-native';
import { Colors } from '../constants/Colors';

export const joinCodeStyles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  root: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: 22,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingBottom: 8,
  },
  title: {
    marginTop: 12,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textMuted,
    textAlign: 'center',
  },
  slotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginTop: 36,
    marginBottom: 8,
  },
  slot: {
    minWidth: 36,
    paddingBottom: 8,
    borderBottomWidth: 3,
    borderBottomColor: Colors.accent,
    alignItems: 'center',
  },
  slotChar: {
    fontSize: 24,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  slotDash: {
    fontSize: 22,
    fontWeight: '400',
    color: Colors.textSubtle,
  },
  codeInput: {
    ...StyleSheet.absoluteFill,
    color: 'transparent',
    // Keeps the invisible digits out of the way, so a tap cannot put the cursor between them.
    fontSize: 1,
  },
  confirmBtn: {
    marginTop: 20,
  },
  error: {
    marginTop: 12,
    textAlign: 'center',
  },
});
