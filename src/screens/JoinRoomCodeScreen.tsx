import React, { useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppButton } from '../components/common/AppButton';
import { AppText } from '../components/common/AppText';
import { Room } from '../components/room/Room';
import { RoomHeader } from '../components/room/RoomHeader';
import { Colors, FilmPalettes } from '../constants/Colors';
import { SCREEN_MARGIN } from '../constants/layout';
import { useI18n } from '../hooks/useI18n';
import type { ScreenProps } from '../navigation/types';
import { ensureAnonymousUser } from '../services/authService';
import { errorKey } from '../services/errors';
import { joinMatchSession } from '../services/sessionService';
import { setSessionParams } from '../store/sessionStore';

const CODE_LENGTH = 6;

export default function JoinRoomCodeScreen({ navigation }: ScreenProps<'JoinRoomCode'>) {
  const { t } = useI18n();
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  const handleConfirm = async () => {
    if (code.length !== CODE_LENGTH || pending) return;
    setError('');
    setPending(true);
    Keyboard.dismiss();
    try {
      const user = await ensureAnonymousUser();
      const sessionId = await joinMatchSession(user.uid, code);
      setSessionParams({ sessionId, code });
      // The code cannot be used twice, so going back must not lead to this screen.
      navigation.reset({ index: 1, routes: [{ name: 'Home' }, { name: 'ModeSelection' }] });
    } catch (e) {
      setError(t(errorKey(e, 'join_error')));
    } finally {
      setPending(false);
    }
  };

  return (
    <Room palette={FilmPalettes.romance}>
      <RoomHeader onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView style={styles.screen} behavior="padding">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <AppText variant="title" accessibilityRole="header">
            {t('join_title')}
          </AppText>
          <AppText style={styles.hint}>{t('join_hint')}</AppText>

          <View style={styles.digits}>
            {Array.from({ length: CODE_LENGTH }, (_, i) => (
              <View
                key={i}
                style={[styles.digit, code[i] && styles.digitFilled, error && styles.digitWrong]}
              >
                <AppText variant="ticket" style={styles.digitText}>
                  {code[i] ?? ''}
                </AppText>
              </View>
            ))}
            {/* Lies over the boxes, so a tap on them always brings the keyboard back. */}
            <TextInput
              style={styles.input}
              value={code}
              onChangeText={(text) => {
                setCode(text.replace(/\D/g, '').slice(0, CODE_LENGTH));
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

          {error ? (
            <AppText style={styles.error} accessibilityRole="alert">
              {error}
            </AppText>
          ) : null}
          <AppButton
            title={t('join_confirm')}
            onPress={handleConfirm}
            loading={pending}
            disabled={code.length !== CODE_LENGTH}
            style={styles.button}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Room>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: SCREEN_MARGIN, paddingTop: 22, paddingBottom: 24 },
  hint: { marginTop: 12 },
  digits: { flexDirection: 'row', gap: 8, marginTop: 30 },
  digit: {
    flex: 1,
    height: 72,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.glass,
  },
  digitFilled: { backgroundColor: Colors.accent },
  digitWrong: { backgroundColor: Colors.alert },
  digitText: { color: Colors.ink, fontSize: 46, lineHeight: 52 },
  input: {
    ...StyleSheet.absoluteFill,
    color: 'transparent',
    // Keeps the invisible digits out of the way, so a tap cannot put the cursor between them.
    fontSize: 1,
  },
  error: { marginTop: 18, color: Colors.alert },
  button: { marginTop: 26 },
});
