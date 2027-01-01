import React from 'react';
import { Alert, BackHandler, DeviceEventEmitter, ScrollView, TextInput } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import AiCurationQuestionsScreen from '../src/screens/AiCurationQuestionsScreen';
import { AI_STALE_MS, generateAiPool } from '../src/services/curationService';
import { clearSessionParams, setSessionParams } from '../src/store/sessionStore';
import { STRINGS } from '../src/i18n/strings';
import { signInAs } from '../test-utils/fakeAuth';
import { Timestamp, fakeFirestore } from '../test-utils/fakeFirestore';
import { press, renderScreen } from '../test-utils/renderScreen';

jest.mock('../src/services/curationService', () => ({
  ...jest.requireActual('../src/services/curationService'),
  generateAiPool: jest.fn(),
}));

jest.mock('../src/services/tmdbService', () => ({ searchFilms: jest.fn(async () => []) }));

const CONSENT = '@filmmatch/aiConsent';
const answer = { submittedAt: Timestamp.fromMillis(1) };
const navigation = { replace: jest.fn(), dispatch: jest.fn() };

const openAs = async (uid, room) => {
  signInAs(uid);
  fakeFirestore.write('sessions/room', {
    hostId: 'host',
    participants: ['host', 'partner'],
    sessionStatus: 'active',
    selectedMode: 'ai',
    aiStatus: 'idle',
    ...room,
  });
  await renderScreen(<AiCurationQuestionsScreen navigation={navigation} />);
};

/** Answers every question in the given language and returns what was stored for the AI. */
const answerIn = async (locale, { redLines = [] } = {}) => {
  const t = STRINGS[locale];
  await AsyncStorage.setItem('@filmmatch/locale', locale);
  await openAs('host');
  await press(t.curation_vibe_laughter);
  await press(t.curation_vibe_cry);
  await press(t.curation_next);
  await press(t.curation_taste_popular);
  await press(t.curation_next);
  await press(t.curation_next);
  for (const key of redLines) await press(t[key]);
  await press(t.curation_finish);
  return fakeFirestore.read('sessions/room').curationResponses?.host;
};

const nextButton = () => screen.getByRole('button', { name: STRINGS.tr.curation_next });
// The name of a chosen ticket also holds the glyph of its check mark.
const choice = (title) => screen.getByRole('checkbox', { name: new RegExp(title) });
const type = (label, text) => fireEvent.changeText(screen.getByLabelText(label), text);

beforeEach(async () => {
  fakeFirestore.reset();
  await AsyncStorage.clear();
  await AsyncStorage.setItem(CONSENT, 'yes');
  clearSessionParams();
  setSessionParams({ sessionId: 'room' });
  jest.clearAllMocks();
  generateAiPool.mockResolvedValue(undefined);
});

it('lets the partner start the generation when the host has left', async () => {
  await openAs('partner', { curationResponses: { host: answer, partner: answer } });

  expect(generateAiPool).toHaveBeenCalledWith('room', 'partner', 'tr');
});

it('starts only once every answer is confirmed by the server', async () => {
  await openAs('host', { curationResponses: { host: { submittedAt: null }, partner: answer } });
  expect(generateAiPool).not.toHaveBeenCalled();

  await act(async () => {
    fakeFirestore.update('sessions/room', { 'curationResponses.host': answer });
  });
  expect(generateAiPool).toHaveBeenCalledTimes(1);
});

it('offers a retry when the generation could not be started', async () => {
  generateAiPool.mockRejectedValue(new Error('offline'));
  await openAs('host', { curationResponses: { host: answer, partner: answer } });

  await waitFor(() => expect(screen.getByText(STRINGS.tr.common_retry)).toBeTruthy());
});

it.each([
  ['host', 1],
  ['partner', 0],
])('a stalled generation is restarted automatically by the %s: %i time(s)', async (uid, times) => {
  await openAs(uid, {
    aiStatus: 'generating',
    aiStartedAt: Timestamp.fromMillis(Date.now() - AI_STALE_MS - 1000),
    curationResponses: { host: answer, partner: answer },
  });

  expect(generateAiPool).toHaveBeenCalledTimes(times);
  expect(screen.getByText(STRINGS.tr.common_retry)).toBeTruthy();
});

it('moves on to films when the partner leaves AI mode', async () => {
  await openAs('host', {
    aiStatus: 'failed',
    curationResponses: { host: answer, partner: answer },
  });
  expect(navigation.replace).not.toHaveBeenCalled();

  await act(async () => {
    fakeFirestore.update('sessions/room', { selectedMode: 'movie' });
  });

  expect(navigation.replace.mock.calls.map(([name]) => name)).toEqual(['Swipe']);
});

it.each(Object.keys(STRINGS))(
  'sends the AI the same answers when the app is in %s',
  async (locale) => {
    const stored = await answerIn(locale, {
      redLines: ['curation_red_horror', 'curation_red_old'],
    });

    expect(stored).toMatchObject({
      vibes: ['laughter', 'a good cry'],
      taste: 'popular',
      redLines: ['horror', 'old films'],
    });
  },
);

it('can be finished without any red lines', async () => {
  expect(await answerIn('tr')).toMatchObject({ redLines: [], redLinesText: '' });
  expect(screen.getByText(STRINGS.tr.curation_partner_waiting)).toBeTruthy();
});

it('follows the room to any other mode', async () => {
  await openAs('host', { selectedMode: 'cinema' });

  expect(navigation.replace).toHaveBeenCalledWith('Swipe');
});

it('offers only choices that work after a failed generation', async () => {
  await openAs('host', {
    aiStatus: 'error',
    curationResponses: { host: answer, partner: answer },
  });
  const t = STRINGS.tr;

  expect(screen.getByText(t.curation_failed)).toBeTruthy();
  expect(screen.getByText(t.common_retry)).toBeTruthy();
  expect(screen.queryByText(t.curation_next)).toBeNull();
  expect(screen.queryByText(t.curation_finish)).toBeNull();
});

it('starts the generation again when asked to after a failure', async () => {
  await openAs('host', {
    aiStatus: 'error',
    curationResponses: { host: answer, partner: answer },
  });
  expect(generateAiPool).not.toHaveBeenCalled();

  await press(STRINGS.tr.common_retry);

  expect(generateAiPool.mock.calls).toEqual([['room', 'host', 'tr']]);
});

it('stops offering a retry once a generation that could not start is under way', async () => {
  generateAiPool.mockRejectedValueOnce(new Error('offline'));
  await openAs('host', { curationResponses: { host: answer, partner: answer } });

  await press(STRINGS.tr.common_retry);

  expect(generateAiPool).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(STRINGS.tr.common_retry)).toBeNull();
});

it.each(['movie', 'tv'])('can move on to %s after a failed generation', async (mode) => {
  await openAs('host', {
    aiStatus: 'failed',
    curationResponses: { host: answer, partner: answer },
  });

  await press(STRINGS.tr[`mode_${mode}_title`]);

  expect(fakeFirestore.read('sessions/room').selectedMode).toBe(mode);
  expect(navigation.replace).toHaveBeenCalledTimes(1);
});

it('says so when the other mode could not be saved, and lets the user try again', async () => {
  await openAs('host', {
    aiStatus: 'failed',
    curationResponses: { host: answer, partner: answer },
  });
  fakeFirestore.failNext('runTransaction');
  await press(STRINGS.tr.mode_movie_title);

  expect(screen.getByText(STRINGS.tr.mode_save_failed)).toBeTruthy();
  expect(navigation.replace).not.toHaveBeenCalled();

  await press(STRINGS.tr.mode_movie_title);
  expect(fakeFirestore.read('sessions/room').selectedMode).toBe('movie');
});

it('offers a retry when a generation stalls while the screen is open', async () => {
  // Real time: on Node 22, switching between fake and real timers in one file blocks the event loop.
  await openAs('partner', {
    aiStatus: 'generating',
    aiStartedAt: Timestamp.fromMillis(Date.now() - AI_STALE_MS + 500),
    curationResponses: { host: answer, partner: answer },
  });
  expect(screen.queryByText(STRINGS.tr.common_retry)).toBeNull();

  expect(await screen.findByText(STRINGS.tr.common_retry, {}, { timeout: 4000 })).toBeTruthy();
  expect(screen.getByText(STRINGS.tr.curation_stalled)).toBeTruthy();
});

it('goes on only once a question is answered, and stores typed answers without outer spaces', async () => {
  const t = STRINGS.tr;
  await openAs('host');
  expect(nextButton()).toBeDisabled();
  await type(t.curation_mood_label, '   ');
  expect(nextButton()).toBeDisabled();
  await type(t.curation_mood_label, ' uzay ');
  await press(t.curation_next);

  expect(nextButton()).toBeDisabled();
  await press(t.curation_taste_mixed);
  await press(t.curation_next);

  await type(t.curation_favorite_question, ' Heat ');
  await press(t.curation_next);
  await type(t.curation_red_note_label, ' savaş ');
  await press(t.curation_finish);

  expect(fakeFirestore.read('sessions/room').curationResponses.host).toMatchObject({
    vibes: [],
    moodText: 'uzay',
    taste: 'mixed',
    favoriteFilm: 'Heat',
    redLines: [],
    redLinesText: 'savaş',
  });
});

it('replaces the oldest of two vibes, and lets a vibe be taken back', async () => {
  const t = STRINGS.tr;
  await openAs('host');
  await press(t.curation_vibe_laughter);
  await press(t.curation_vibe_cry);
  await press(t.curation_vibe_romance);

  expect(choice(t.curation_vibe_laughter)).not.toBeChecked();
  expect(choice(t.curation_vibe_cry)).toBeChecked();
  expect(choice(t.curation_vibe_romance)).toBeChecked();

  await press(t.curation_vibe_cry);
  expect(choice(t.curation_vibe_cry)).not.toBeChecked();
});

it('keeps the answers when going back a question', async () => {
  const t = STRINGS.tr;
  await openAs('host');
  await press(t.curation_vibe_laughter);
  await press(t.curation_next);
  await fireEvent.press(screen.getByRole('button', { name: t.home_back }));

  expect(choice(t.curation_vibe_laughter)).toBeChecked();
});

describe('before the first use', () => {
  const t = STRINGS.tr;
  const question = () => screen.queryByText(t.curation_vibe_question);
  beforeEach(() => AsyncStorage.removeItem(CONSENT));

  it('explains the AI and asks nothing until the person agrees, once per phone', async () => {
    await openAs('host');
    expect(screen.getByText(t.consent_body)).toBeTruthy();
    expect(screen.getByRole('link', { name: t.legal_privacy_policy })).toBeTruthy();
    expect(question()).toBeNull();

    await press(t.consent_accept);
    expect(question()).toBeTruthy();

    await screen.unmount();
    await openAs('host');
    expect(question()).toBeTruthy();
  });

  it('lets both people go on without the AI when one does not agree', async () => {
    await openAs('host', { curationResponses: { partner: answer } });
    await press(t.mode_movie_title);

    expect(fakeFirestore.read('sessions/room').selectedMode).toBe('movie');
    expect(navigation.replace).toHaveBeenCalledWith('Swipe');
    expect(generateAiPool).not.toHaveBeenCalled();
  });
});

describe("Android's back button", () => {
  const t = STRINGS.tr;
  let goBack;
  beforeEach(() => {
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      goBack = handler;
      return { remove: () => {} };
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it('goes back one question, and asks about leaving only on the first', async () => {
    await openAs('host');
    await press(t.curation_vibe_laughter);
    await press(t.curation_next);

    // Two quick presses, before the first one has been rendered.
    await act(async () => {
      expect(goBack()).toBe(true);
      goBack();
    });
    expect(choice(t.curation_vibe_laughter)).toBeChecked();
    expect(Alert.alert).not.toHaveBeenCalled();

    await act(async () => goBack());
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });

  it('asks about leaving once the questions are answered', async () => {
    await answerIn('tr');
    await act(async () => goBack());

    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });
});

it('keeps the answers when they could not be saved, so they can be sent again', async () => {
  const t = STRINGS.tr;
  fakeFirestore.failNext('updateDoc');
  expect(await answerIn('tr', { redLines: ['curation_red_horror'] })).toBeUndefined();

  expect(screen.getByText(t.curation_save_failed)).toBeTruthy();
  expect(choice(t.curation_red_horror)).toBeChecked();

  await press(t.curation_finish);
  expect(fakeFirestore.read('sessions/room').curationResponses.host).toMatchObject({
    vibes: ['laughter', 'a good cry'],
    redLines: ['horror'],
  });
});

it('does not move on to the films of a room that has ended', async () => {
  await openAs('host', { sessionStatus: 'completed', selectedMode: 'movie' });

  expect(navigation.replace).not.toHaveBeenCalled();
  expect(navigation.dispatch).toHaveBeenCalledTimes(1);
});

describe('the text field above the keyboard', () => {
  const t = STRINGS.tr;
  const { scrollTo, getInnerViewRef } = ScrollView.prototype;
  const keyboard = (event) => act(async () => DeviceEventEmitter.emit(event, {}));
  const focus = (field) =>
    jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue(field);
  /** A focused field at this place in the questions. */
  const fieldAt = (top, height) =>
    focus({ measureLayout: (_content, onMeasured) => onMeasured(0, top, 346, height) });
  // The events of the list around the field, which is the nearest one to handle them.
  const send = (event, ...args) =>
    fireEvent(screen.getByLabelText(t.curation_mood_label), event, ...args);
  const showUpTo = (height) => send('layout', { nativeEvent: { layout: { height } } });
  const growTo = (height) => send('contentSizeChange', 390, height);

  beforeEach(async () => {
    await openAs('host');
    scrollTo.mockClear();
    getInnerViewRef.mockReturnValue({});
  });

  afterEach(async () => {
    await keyboard('keyboardDidHide');
    jest.restoreAllMocks();
  });

  it('is scrolled into view once the keyboard is up, not while it still rises', async () => {
    fieldAt(412, 80);
    await growTo(560);
    await keyboard('keyboardWillShow');
    await showUpTo(318);
    expect(scrollTo).not.toHaveBeenCalled();

    await keyboard('keyboardDidShow');
    expect(scrollTo.mock.calls).toEqual([[{ y: 560 - 318, animated: true }]]);
  });

  it.each([
    ['a note that grows is followed', 412, 140, 620, 620 - 318],
    ['a note longer than the visible part shows its last line', 412, 400, 880, 412 + 400 - 318],
    ['a search field stays at the top when its results do not fit', 156, 58, 610, 156],
    ['a search field stays where it is while everything fits', 156, 58, 238, 0],
  ])('%s', async (_what, top, height, content, y) => {
    await showUpTo(318);
    await keyboard('keyboardDidShow');
    fieldAt(top, height);
    await growTo(content);

    expect(scrollTo).toHaveBeenLastCalledWith({ y, animated: true });
  });

  it('does not move a question whose field is not being typed in', async () => {
    fieldAt(412, 80);
    await growTo(560);
    focus(null);
    await keyboard('keyboardDidShow');
    await growTo(620);

    expect(scrollTo).not.toHaveBeenCalled();
  });
});
