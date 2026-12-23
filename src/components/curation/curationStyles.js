import { StyleSheet } from 'react-native';
import { Colors } from '../../constants/Colors';

/** Styles shared by the four question steps. */
export const curationStyles = StyleSheet.create({
  card: {
    marginTop: 22,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardSubtitle: {
    marginTop: 6,
    color: Colors.textMuted,
  },
  optionActive: {
    borderColor: Colors.accent,
  },
  optionLabel: {
    marginTop: 4,
    color: Colors.textSecondary,
  },
  optionLabelActive: {
    color: Colors.textPrimary,
  },
  optionEmoji: {
    fontSize: 26,
    color: Colors.textPrimary,
  },
  fieldLabel: {
    marginTop: 16,
    color: Colors.textSecondary,
  },
  textArea: {
    marginTop: 8,
    minHeight: 88,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 14,
    color: Colors.textPrimary,
    fontSize: 15,
    borderWidth: 1,
    borderColor: Colors.border,
    textAlignVertical: 'top',
  },
});
