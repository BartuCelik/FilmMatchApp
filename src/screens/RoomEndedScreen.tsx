import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppButton } from '../components/common/AppButton';
import { AppText } from '../components/common/AppText';
import { Room } from '../components/room/Room';
import { TornTicket } from '../components/room/TornTicket';
import { FilmPalettes } from '../constants/Colors';
import { SCREEN_MARGIN } from '../constants/layout';
import { useI18n } from '../hooks/useI18n';
import type { ScreenProps } from '../navigation/types';

/** The partner left ('ended') or the room was deleted ('missing'). Home lies below it. */
export default function RoomEndedScreen({ navigation, route }: ScreenProps<'RoomEnded'>) {
  const { t } = useI18n();
  const { reason, isHost } = route.params;
  return (
    <Room palette={FilmPalettes.mystery}>
      <ScrollView contentContainerStyle={styles.content}>
        <TornTicket isHost={isHost} missing={isHost ? 'guest' : 'host'} />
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
      </ScrollView>
    </Room>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: SCREEN_MARGIN, paddingTop: 80, paddingBottom: 12 },
  title: { marginTop: 40, textAlign: 'center' },
  text: { marginTop: 14, marginHorizontal: 20, textAlign: 'center' },
  buttons: { marginTop: 'auto', paddingTop: 24, gap: 10 },
});
