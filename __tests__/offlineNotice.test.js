import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, screen } from '@testing-library/react-native';
import AiCurationQuestionsScreen from '../src/screens/AiCurationQuestionsScreen';
import ModeSelectionScreen from '../src/screens/ModeSelectionScreen';
import { setSessionParams } from '../src/store/sessionStore';
import { STRINGS } from '../src/i18n/strings';
import { signInAs } from '../test-utils/fakeAuth';
import { Timestamp, fakeFirestore } from '../test-utils/fakeFirestore';
import { setConnected } from '../test-utils/fakeNetwork';
import { press, renderScreen } from '../test-utils/renderScreen';

jest.mock('../src/services/tmdbService', () => ({ searchFilms: jest.fn(async () => []) }));

const t = STRINGS.tr;
const navigation = { replace: jest.fn(), dispatch: jest.fn() };
const answer = { submittedAt: Timestamp.fromMillis(1) };

const open = async (Screen, room) => {
  fakeFirestore.write('sessions/room', {
    hostId: 'host',
    participants: ['host', 'partner'],
    code: '123456',
    sessionStatus: 'active',
    aiStatus: 'idle',
    ...room,
  });
  await renderScreen(<Screen navigation={navigation} route={{}} />);
};
const pass = (ms) => act(async () => jest.advanceTimersByTime(ms));
const setOffline = (value) => act(async () => fakeFirestore.setOffline(value));
const notice = () => screen.queryByText(t.room_offline);

beforeEach(async () => {
  jest.useFakeTimers();
  fakeFirestore.reset();
  setConnected(true);
  await AsyncStorage.clear();
  signInAs('host');
  setSessionParams({ sessionId: 'room', code: '123456' });
});

const ai = { selectedMode: 'ai' };
const agreed = () => AsyncStorage.setItem('@filmmatch/aiConsent', 'yes');

it.each([
  ['waiting for a partner', ModeSelectionScreen, { participants: ['host'] }, 'wait_title'],
  ['choosing a mode', ModeSelectionScreen, {}, 'mode_title'],
  ['asked for consent', AiCurationQuestionsScreen, ai, 'consent_title'],
  ['answering', AiCurationQuestionsScreen, ai, 'curation_vibe_question', agreed],
  [
    'waiting for the answers of the partner',
    AiCurationQuestionsScreen,
    { ...ai, curationResponses: { host: answer } },
    'curation_partner_waiting',
  ],
  [
    'waiting for the films',
    AiCurationQuestionsScreen,
    {
      ...ai,
      aiStatus: 'generating',
      aiStartedAt: Timestamp.fromMillis(Date.now()),
      curationResponses: { host: answer, partner: answer },
    },
    'curation_generating_title',
  ],
])('says while %s that the connection is lost, until it is back', async (...args) => {
  const [, Screen, room, visibleKey, prepare] = args;
  await prepare?.();
  await open(Screen, room);
  expect(screen.getByText(t[visibleKey])).toBeTruthy();

  await setOffline(true);
  await pass(7999);
  expect(notice()).toBeNull();
  await pass(1);
  expect(notice()).toBeTruthy();
  expect(screen.getByText(t[visibleKey])).toBeTruthy();

  await setOffline(false);
  expect(notice()).toBeNull();
});

it('says so when the phone loses its network, which Firestore does not notice there', async () => {
  await open(ModeSelectionScreen, {});

  await act(async () => setConnected(false));
  await pass(7999);
  expect(notice()).toBeNull();
  await pass(1);
  expect(notice()).toBeTruthy();

  await act(async () => setConnected(true));
  expect(notice()).toBeNull();
});

it('does not warn about a network that is back within seconds', async () => {
  await open(ModeSelectionScreen, {});
  await act(async () => setConnected(false));
  await pass(5000);
  await act(async () => setConnected(true));
  await pass(20000);

  expect(notice()).toBeNull();
});

it('says so when the own answers do not reach the server, though the room shows them', async () => {
  await agreed();
  await open(AiCurationQuestionsScreen, ai);
  await press(t.curation_vibe_laughter);
  await press(t.curation_next);
  await press(t.curation_taste_popular);
  await press(t.curation_next);
  await press(t.curation_next);
  fakeFirestore.setPendingWrites(true);
  await press(t.curation_finish);
  expect(screen.getByText(t.curation_partner_waiting)).toBeTruthy();

  await pass(8000);
  expect(notice()).toBeTruthy();
});

it('says so when the room itself cannot be loaded', async () => {
  fakeFirestore.setOffline(true);
  await renderScreen(<ModeSelectionScreen navigation={navigation} route={{}} />);
  await pass(8000);

  expect(notice()).toBeTruthy();
});
