import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '../components/common/AppButton';
import { AppText } from '../components/common/AppText';
import { Room } from '../components/room/Room';
import { TornTicket } from '../components/room/TornTicket';
import { FilmPalettes } from '../constants/Colors';
import { useI18n } from '../hooks/useI18n';

/** The partner left ('ended') or the room was deleted ('missing'). Home lies below it. */
export default function RoomEndedScreen({ navigation, route }) {
  const { t } = useI18n();
  const { reason } = route.params;
  return (
    <Room palette={FilmPalettes.mystery}>
      <View style={styles.content}>
        <TornTicket isHost missing="guest" />
        <AppText variant="title" style={styles.title} accessibilityRole="header">
          {t(`session_${reason}_title`)}
        </AppText>
        <AppText style={styles.text}>{t(`session_${reason}_body`)}</AppText>
        <View style={styles.buttons}>
          <AppButton
            title={t('session_new_room')}
            onPress={() => navigation.replace('Name', { next: 'create' })}
          />
          <AppButton
            title={t('session_home')}
            variant="secondary"
            onPress={() => navigation.popToTop()}
          />
        </View>
      </View>
    </Room>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, paddingHorizontal: 22, paddingTop: 80, paddingBottom: 12 },
  title: { marginTop: 40, textAlign: 'center' },
  text: { marginTop: 14, marginHorizontal: 20, textAlign: 'center' },
  buttons: { marginTop: 'auto', gap: 10 },
});
