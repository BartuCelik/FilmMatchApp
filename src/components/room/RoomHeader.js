import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SCREEN_MARGIN } from '../../constants/layout';
import { useI18n } from '../../hooks/useI18n';
import { AppText } from '../common/AppText';
import { IconButton } from '../common/IconButton';

/** Top bar of a screen, with `children` on the right. `leavesRoom` turns the arrow into a cross. */
export function RoomHeader({ leavesRoom = false, onBack, title, children }) {
  const { t } = useI18n();
  return (
    <View style={styles.bar}>
      <View style={styles.side}>
        <IconButton
          icon={leavesRoom ? 'close' : 'chevron-back'}
          onPress={onBack}
          label={t(leavesRoom ? 'room_leave' : 'home_back')}
        />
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
    paddingRight: SCREEN_MARGIN,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 20,
  },
  side: { flex: 1, alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
});
