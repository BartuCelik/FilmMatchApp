import React, { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { FavoriteFilmStep } from '../src/components/curation/FavoriteFilmStep';
import { STRINGS } from '../src/i18n/strings';
import { searchFilms } from '../src/services/tmdbService';

jest.mock('../src/services/tmdbService', () => ({ searchFilms: jest.fn() }));
jest.mock('../src/hooks/useI18n', () => {
  const { STRINGS: all } = jest.requireActual('../src/i18n/strings');
  return { useI18n: () => ({ locale: 'tr', t: (key) => all.tr[key] }) };
});

const interstellar = {
  id: 1,
  title: 'Yıldızlararası',
  originalTitle: 'Interstellar',
  year: '2014',
  image: null,
};
const heat = { id: 2, title: 'Heat', originalTitle: 'Heat', year: '1995', image: null };
const field = () => screen.getByPlaceholderText(STRINGS.tr.curation_favorite_placeholder);

function Step() {
  const [answers, setAnswers] = useState({ favoriteFilm: '' });
  return <FavoriteFilmStep answers={answers} onChange={setAnswers} />;
}

const type = async (text, wait = 500) => {
  await fireEvent.changeText(field(), text);
  await act(async () => jest.advanceTimersByTime(wait));
};

beforeEach(async () => {
  jest.useFakeTimers();
  searchFilms.mockReset().mockResolvedValue([interstellar, heat]);
  await render(<Step />);
});

afterEach(() => {
  jest.useRealTimers();
});

it.each([
  ['Yıldızlararası (2014)', 'Yıldızlararası (Interstellar, 2014)'],
  ['Heat (1995)', 'Heat (1995)'],
])('keeps the picked film %s as the answer and closes the list', async (shown, answer) => {
  await type('film');
  await fireEvent.press(screen.getByText(shown));
  await act(async () => jest.advanceTimersByTime(500));

  expect(field().props.value).toBe(answer);
  expect(screen.queryByText(shown)).toBeNull();
  expect(searchFilms).toHaveBeenCalledTimes(1);
});

it('searches once typing pauses, and not for a single letter', async () => {
  await type('h');
  await type('he', 100);
  await type('heat');

  expect(searchFilms.mock.calls).toEqual([['heat', 'tr']]);
});

it('keeps the films while the next letters are searched, so the list does not jump', async () => {
  await type('hea');
  await type('heat', 100);
  expect(screen.getByText('Heat (1995)')).toBeTruthy();

  searchFilms.mockResolvedValueOnce([interstellar]);
  await act(async () => jest.advanceTimersByTime(500));
  expect(screen.queryByText('Heat (1995)')).toBeNull();
  expect(screen.getByText('Yıldızlararası (2014)')).toBeTruthy();
});

it('drops the results of an earlier text and keeps free text as the answer', async () => {
  let finishFirst;
  searchFilms.mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)));
  searchFilms.mockResolvedValueOnce([]);
  await type('hea');
  await type('my own film');
  await act(async () => finishFirst([heat]));

  expect(screen.queryByText('Heat (1995)')).toBeNull();
  expect(field().props.value).toBe('my own film');
});
