import React, { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppButton } from '../components/common/AppButton';
import { AppText } from '../components/common/AppText';
import { LanguageMenu } from '../components/common/LanguageMenu';
import { LegalFooter } from '../components/common/LegalFooter';
import { DeleteDataLink } from '../components/home/DeleteDataLink';
import { HomeScene } from '../components/home/HomeScene';
import { SceneColors } from '../constants/Colors';
import { SCREEN_MARGIN } from '../constants/layout';
import { useI18n } from '../hooks/useI18n';
import type { ScreenProps } from '../navigation/types';

export default function HomeScreen({ navigation }: ScreenProps<'Home'>) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [deleting, setDeleting] = useState(false);

  return (
    <View style={styles.room}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 12 }]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <HomeScene width={width} height={Math.min(width * 1.2, height * 0.52)} />
        <AppText variant="display" style={styles.title} accessibilityRole="header">
          {t('home_title')}
        </AppText>
        <View style={styles.bottom}>
          <AppButton
            title={t('home_create_room')}
            onPress={() => navigation.navigate('Name', { next: 'create' })}
            disabled={deleting}
          />
          <AppButton
            title={t('home_join_room')}
            variant="secondary"
            onPress={() => navigation.navigate('Name', { next: 'join' })}
            disabled={deleting}
          />
          <LegalFooter style={styles.legal}>
            <DeleteDataLink deleting={deleting} setDeleting={setDeleting} />
          </LegalFooter>
        </View>
      </ScrollView>
      <View style={[styles.language, { top: insets.top + 6 }]}>
        <LanguageMenu />
      </View>
      <StatusBar style="light" />
    </View>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, backgroundColor: SceneColors.sofa },
  content: { flexGrow: 1 },
  title: { marginTop: 24, marginHorizontal: 24 },
  bottom: { marginTop: 'auto', paddingTop: 24, paddingHorizontal: SCREEN_MARGIN, gap: 12 },
  legal: { marginTop: 6 },
  language: { position: 'absolute', right: SCREEN_MARGIN },
});
