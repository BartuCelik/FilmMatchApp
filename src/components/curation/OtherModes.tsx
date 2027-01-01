import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../../hooks/useI18n';
import { AppButton } from '../common/AppButton';
import type { SwitchModeProps } from './types';

interface Props extends Pick<SwitchModeProps, 'onSwitchMode'> {
  disabled: boolean;
}

/** The modes that work without the AI. */
export function OtherModes({ disabled, onSwitchMode }: Props) {
  const { t } = useI18n();
  return (
    <View style={styles.modes}>
      {(['movie', 'tv'] as const).map((mode) => (
        <AppButton
          key={mode}
          title={t(`mode_${mode}_title`)}
          variant="secondary"
          onPress={() => onSwitchMode(mode)}
          disabled={disabled}
          style={styles.mode}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  modes: { flexDirection: 'row', gap: 10 },
  mode: { flex: 1 },
});
