import React from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';
import { useI18n } from '../../hooks/useI18n';
import { deleteMyData } from '../../services/myDataService';
import { AppText } from '../common/AppText';

/** The screen holds `deleting`, because no room may be started meanwhile. */
export function DeleteDataLink({ deleting, setDeleting }) {
  const { t } = useI18n();

  const deleteData = async () => {
    setDeleting(true);
    try {
      await deleteMyData();
      Alert.alert(t('delete_done'));
    } catch {
      Alert.alert(t('delete_failed'));
    } finally {
      setDeleting(false);
    }
  };

  const ask = () =>
    Alert.alert(t('delete_title'), t('delete_body'), [
      { text: t('leave_cancel'), style: 'cancel' },
      { text: t('delete_confirm'), style: 'destructive', onPress: deleteData },
    ]);

  return (
    <Pressable
      onPress={ask}
      disabled={deleting}
      accessibilityRole="button"
      accessibilityState={{ disabled: deleting, busy: deleting }}
      hitSlop={12}
    >
      <AppText variant="caption" style={styles.link}>
        {t(deleting ? 'delete_busy' : 'delete_link')}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({ link: { textDecorationLine: 'underline' } });
