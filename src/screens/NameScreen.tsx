import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { AlertStrip } from '../components/common/AlertStrip';
import { AppButton } from '../components/common/AppButton';
import { AppText } from '../components/common/AppText';
import { Room } from '../components/room/Room';
import { RoomHeader } from '../components/room/RoomHeader';
import { TicketPaper } from '../components/ticket/TicketPaper';
import { Colors, FilmPalettes, Fonts } from '../constants/Colors';
import { SCREEN_MARGIN } from '../constants/layout';
import { useI18n } from '../hooks/useI18n';
import type { ScreenProps } from '../navigation/types';
import { ensureAnonymousUser } from '../services/authService';
import { errorKey } from '../services/errors';
import { createMatchSession } from '../services/sessionService';
import { setSessionParams } from '../store/sessionStore';

const TICKET_HEIGHT = 232;
const TEAR_Y = 164;
const MAX_NAME_LENGTH = 20;
const NAME_SIZE = 84;
const NAME_LINE_HEIGHT = 96;

/** Asks for the name, then creates a room or goes on to the code. */
export default function NameScreen({ navigation, route }: ScreenProps<'Name'>) {
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const username = name.trim();
  const ticketWidth = width - 2 * SCREEN_MARGIN;
  // A text field cannot shrink its text to fit; a letter is about half as wide as it is high.
  const nameSize = Math.min(NAME_SIZE, (ticketWidth - 48) / (Math.max(name.length, 1) * 0.5));

  const handleContinue = async () => {
    if (!username || creating) return;
    setSessionParams({ username });
    if (route.params.next === 'join') {
      navigation.navigate('JoinRoomCode');
      return;
    }
    setError('');
    setCreating(true);
    try {
      const user = await ensureAnonymousUser();
      const { sessionId, sessionCode } = await createMatchSession(user.uid);
      setSessionParams({ sessionId, code: sessionCode });
      navigation.replace('ModeSelection');
    } catch (e) {
      setError(t(errorKey(e, 'home_create_error')));
      setCreating(false);
    }
  };

  return (
    <Room palette={FilmPalettes.romance}>
      <RoomHeader onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView style={styles.screen} behavior="padding">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <AppText variant="title" accessibilityRole="header">
            {t('name_title')}
          </AppText>
          <View style={styles.ticket}>
            <TicketPaper
              width={ticketWidth}
              height={TICKET_HEIGHT}
              notchY={TEAR_Y}
              tearY={TEAR_Y}
              color={Colors.accent}
            />
            <AppText variant="strong" style={styles.onTicket}>
              {t('name_label')}
            </AppText>
            <TextInput
              style={[styles.name, { fontSize: nameSize }]}
              value={name}
              onChangeText={setName}
              onSubmitEditing={handleContinue}
              maxLength={MAX_NAME_LENGTH}
              maxFontSizeMultiplier={1}
              autoFocus
              autoCorrect={false}
              autoComplete="given-name"
              returnKeyType="next"
              editable={!creating}
              selectionColor={Colors.ink}
              accessibilityLabel={t('name_label')}
            />
            <AppText variant="strong" style={[styles.onTicket, styles.hint]}>
              {t('name_hint')}
            </AppText>
          </View>
          {error ? <AlertStrip message={error} style={styles.error} /> : null}
          <AppButton
            title={t('home_continue')}
            onPress={handleContinue}
            loading={creating}
            disabled={!username}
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
  ticket: { height: TICKET_HEIGHT, marginTop: 28, paddingHorizontal: 24, paddingTop: 24 },
  onTicket: { color: Colors.ink },
  name: {
    // On the web a text field would otherwise lie behind the paper.
    position: 'relative',
    height: NAME_LINE_HEIGHT,
    marginTop: 4,
    padding: 0,
    fontFamily: Fonts.ticket,
    color: Colors.ink,
  },
  hint: { position: 'absolute', left: 24, right: 24, top: TEAR_Y + 14 },
  error: { marginTop: 20 },
  button: { marginTop: 24 },
});
