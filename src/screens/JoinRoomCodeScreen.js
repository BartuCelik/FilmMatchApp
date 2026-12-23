import React, { useState } from 'react';
import { Keyboard, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppButton } from '../components/common/AppButton';
import { AppText } from '../components/common/AppText';
import { IconSquare } from '../components/common/IconSquare';
import { WedgeBackground } from '../components/common/WedgeBackground';
import { Ionicons } from '@expo/vector-icons';
import { PreferencesHeaderControls } from '../components/common/PreferencesHeaderControls';
import { useI18n } from '../hooks/useI18n';
import { ensureAnonymousUser } from '../services/authService';
import { errorKey } from '../services/errors';
import { joinMatchSession } from '../services/sessionService';
import { setSessionParams } from '../store/sessionStore';
import { Colors } from '../constants/Colors';
import { joinCodeStyles as styles } from './JoinRoomCodeScreen.styles';

export default function JoinRoomCodeScreen({ navigation, route }) {
  const { t } = useI18n();

  const { username, avatarId } = route.params;

  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const handleConfirm = async () => {
    if (code.length !== 6 || pending) return;
    setError('');
    setPending(true);
    Keyboard.dismiss();
    try {
      const user = await ensureAnonymousUser();
      const sessionId = await joinMatchSession(user.uid, code, avatarId);
      setSessionParams({
        username,
        sessionId,
        code,
      });
      navigation.navigate('ModeSelection');
    } catch (e) {
      setError(t(errorKey(e, 'join_error')));
    } finally {
      setPending(false);
    }
  };

  const slots = Array.from({ length: 6 }, (_, i) => code[i] ?? null);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <View style={styles.root}>
        <WedgeBackground shape="list" />
        <View style={styles.topBar}>
          <IconSquare
            variant="accent"
            onPress={() => navigation.goBack()}
            accessibilityLabel={t('home_back')}
          >
            <Ionicons name="chevron-back" size={20} color={Colors.onAccent} />
          </IconSquare>
          <PreferencesHeaderControls />
        </View>

        <AppText variant="screenTitle" style={styles.title}>
          {t('join_title')}
        </AppText>
        <Text style={styles.subtitle}>{t('join_subtitle')}</Text>

        <View style={styles.slotsRow}>
          {slots.map((ch, i) => (
            <View key={i} style={styles.slot}>
              {ch != null ? (
                <Text style={styles.slotChar}>{ch}</Text>
              ) : (
                <Text style={styles.slotDash}>—</Text>
              )}
            </View>
          ))}
          {/* Lies over the slots, so a tap on them always brings the keyboard back. */}
          <TextInput
            style={styles.codeInput}
            value={code}
            onChangeText={(text) => {
              setCode(text.replace(/\D/g, '').slice(0, 6));
              setError('');
            }}
            autoFocus
            caretHidden
            keyboardType="number-pad"
            editable={!pending}
            importantForAutofill="no"
            accessibilityLabel={t('join_subtitle')}
          />
        </View>

        <AppButton
          title={t('join_confirm')}
          onPress={handleConfirm}
          loading={pending}
          disabled={code.length !== 6}
          style={styles.confirmBtn}
        />

        {error ? (
          <AppText variant="error" style={[styles.error, { color: Colors.errorSoft }]}>
            {error}
          </AppText>
        ) : null}
      </View>
    </SafeAreaView>
  );
}
