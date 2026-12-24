import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import { AppText } from '../common/AppText';

/** Who is who: the host is always yellow and on the left, the one who joined pink. */
export function usePeople(isHost) {
  const { t } = useI18n();
  const you = t('person_you');
  const partner = t('person_partner');
  return isHost ? { host: you, guest: partner } : { host: partner, guest: you };
}

export function People({ isHost }) {
  const { host, guest } = usePeople(isHost);
  return (
    <View style={styles.row} accessible accessibilityLabel={`${host}, ${guest}`}>
      <View style={[styles.person, styles.host]}>
        <AppText variant="strong" style={styles.initial}>
          {host[0]}
        </AppText>
      </View>
      <View style={[styles.person, styles.guest]}>
        <AppText variant="strong" style={styles.initial}>
          {guest[0]}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  person: { alignItems: 'center', justifyContent: 'center' },
  host: { width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.personA },
  guest: {
    width: 42,
    height: 42,
    borderRadius: 21,
    marginLeft: -11,
    borderWidth: 3,
    borderColor: Colors.personRing,
    backgroundColor: Colors.personB,
  },
  initial: { color: Colors.ink },
});
