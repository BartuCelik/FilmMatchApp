import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../../hooks/useI18n';
import { AppText } from '../common/AppText';
import { IconButton } from '../common/IconButton';

/** Top bar of a screen: the way out on the left, `children` on the right. */
export function RoomHeader({ icon = 'chevron-back', backLabel, onBack, title, children }) {
  const { t } = useI18n();
  return (
    <View style={styles.bar}>
      <View style={styles.side}>
        <IconButton icon={icon} onPress={onBack} label={backLabel ?? t('home_back')} />
      </View>
      <AppText variant="strong">{title}</AppText>
      <View style={[styles.side, styles.right]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 52,
    paddingLeft: 12,
    paddingRight: 22,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 20,
  },
  side: { flex: 1, alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
});
