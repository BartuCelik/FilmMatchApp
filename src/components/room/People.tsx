import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../constants/Colors';
import { useI18n } from '../../hooks/useI18n';
import { useSessionParams } from '../../store/sessionStore';
import { AppText } from '../common/AppText';

/** Who is who: the host is always yellow and on the left, the one who joined pink. */
export function usePeople(isHost: boolean) {
  const { t } = useI18n();
  const you = t('person_you');
  const partner = t('person_partner');
  return isHost ? { host: you, guest: partner } : { host: partner, guest: you };
}

/** Your own initial. The partner is a figure, because their name never leaves their phone. */
function Face({ isYou }: { isYou: boolean }) {
  const { t, locale } = useI18n();
  const { username } = useSessionParams();
  if (!isYou) return <Ionicons name="person" size={18} color={Colors.ink} />;
  // The name is already forgotten while the screen of a room you left fades out.
  const [initial] = username || t('person_you');
  return (
    <AppText variant="strong" style={styles.initial} maxFontSizeMultiplier={1}>
      {initial.toLocaleUpperCase(locale)}
    </AppText>
  );
}

export function People({ isHost }: { isHost: boolean }) {
  const { host, guest } = usePeople(isHost);
  return (
    <View style={styles.row} accessible accessibilityLabel={`${host}, ${guest}`}>
      <View style={[styles.person, styles.host]}>
        <Face isYou={isHost} />
      </View>
      <View style={[styles.person, styles.guest]}>
        <Face isYou={!isHost} />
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
