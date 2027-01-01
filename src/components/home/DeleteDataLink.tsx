import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useI18n } from '../../hooks/useI18n';
import { deleteMyData } from '../../services/myDataService';
import { AppText } from '../common/AppText';
import { showAlert } from '../common/showAlert';

interface Props {
  deleting: boolean;
  setDeleting: (deleting: boolean) => void;
}

/** The screen holds `deleting`, because no room may be started meanwhile. */
export function DeleteDataLink({ deleting, setDeleting }: Props) {
  const { t } = useI18n();

  const deleteData = async () => {
    setDeleting(true);
    try {
      await deleteMyData();
      showAlert(t('delete_done'));
    } catch {
      showAlert(t('delete_failed'));
    } finally {
      setDeleting(false);
    }
  };

  const ask = () =>
    showAlert(t('delete_title'), t('delete_body'), [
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
