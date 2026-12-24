import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../constants/Colors';
import { SUPPORTED_LOCALES, useAppPreferences } from '../../context/AppPreferencesContext';
import { AppText } from './AppText';

export function LanguageMenu() {
  const { setLocale, locale } = useAppPreferences();
  const [open, setOpen] = useState(false);

  return (
    <View>
      <Pressable
        style={styles.chip}
        onPress={() => setOpen((prev) => !prev)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <AppText variant="strong">{locale.toUpperCase()}</AppText>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={Colors.text} />
      </Pressable>
      {open ? (
        <View style={styles.menu}>
          {SUPPORTED_LOCALES.map((lang) => {
            const selected = lang === locale;
            return (
              <Pressable
                key={lang}
                style={[styles.item, selected && styles.itemSelected]}
                onPress={() => {
                  setLocale(lang);
                  setOpen(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <AppText variant="strong" style={selected && styles.textSelected}>
                  {lang.toUpperCase()}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.shade,
  },
  menu: {
    position: 'absolute',
    top: 50,
    right: 0,
    padding: 6,
    borderRadius: 20,
    backgroundColor: Colors.ink,
  },
  item: {
    minWidth: 64,
    minHeight: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemSelected: { backgroundColor: Colors.personA },
  textSelected: { color: Colors.ink },
});
