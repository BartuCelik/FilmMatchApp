import React from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SCREEN_MARGIN } from '../../constants/layout';
import { useI18n } from '../../hooks/useI18n';
import { AlertStrip } from '../common/AlertStrip';
import { AppText } from '../common/AppText';
import { IconButton } from '../common/IconButton';

interface Props {
  /** Turns the arrow into a cross. */
  leavesRoom?: boolean;
  /** Shows below the bar that the connection is lost. */
  offline?: boolean;
  onBack: () => void;
  title?: string;
  children?: ReactNode;
}

/** Top bar of a screen, with `children` on the right. */
export function RoomHeader({
  leavesRoom = false,
  offline = false,
  onBack,
  title,
  children,
}: Props) {
  const { t } = useI18n();
  return (
    <>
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
      {offline ? <AlertStrip message={t('room_offline')} style={styles.offline} /> : null}
    </>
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
  offline: { marginTop: 8, marginHorizontal: SCREEN_MARGIN },
});
