import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../constants/Colors';
import { SUPPORTED_LOCALES, useAppPreferences } from '../../context/AppPreferencesContext';

export function PreferencesHeaderControls() {
  const { setLocale, locale } = useAppPreferences();
  const [isLanguageMenuOpen, setLanguageMenuOpen] = useState(false);

  return (
    <View style={styles.row}>
      <View style={styles.languageMenuWrap}>
        <TouchableOpacity
          style={[styles.langChip, styles.langChipActive]}
          onPress={() => setLanguageMenuOpen((prev) => !prev)}
          activeOpacity={0.85}
        >
          <Text style={[styles.langChipText, styles.langChipTextActive]}>
            {locale.toUpperCase()}
          </Text>
          <Ionicons
            name={isLanguageMenuOpen ? 'chevron-up' : 'chevron-down'}
            size={14}
            color={Colors.textPrimary}
            style={styles.chevron}
          />
        </TouchableOpacity>
        {isLanguageMenuOpen && (
          <View style={styles.langMenu}>
            {SUPPORTED_LOCALES.map((lang) => (
              <TouchableOpacity
                key={lang}
                style={[styles.langMenuItem, locale === lang && styles.langChipActive]}
                onPress={() => {
                  setLocale(lang);
                  setLanguageMenuOpen(false);
                }}
                activeOpacity={0.85}
              >
                <Text style={[styles.langChipText, locale === lang && styles.langChipTextActive]}>
                  {lang.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    zIndex: 20,
  },
  languageMenuWrap: {
    position: 'relative',
    zIndex: 25,
  },
  langChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface2,
  },
  langChipActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentDeep,
  },
  langChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  langChipTextActive: {
    color: Colors.textPrimary,
  },
  chevron: {
    marginLeft: 6,
  },
  langMenu: {
    position: 'absolute',
    top: 40,
    right: 0,
    minWidth: 60,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    padding: 6,
    gap: 6,
  },
  langMenuItem: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface2,
    alignItems: 'center',
  },
});
