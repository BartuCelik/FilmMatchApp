import { expo } from '../app.json';
import { STRINGS } from '../src/i18n/strings';

const { tr, ...translations } = STRINGS;

describe.each(Object.entries(translations))('%s translation', (_locale, strings) => {
  it('has the same keys as Turkish', () => {
    expect(Object.keys(strings).sort()).toEqual(Object.keys(tr).sort());
  });

  it('has no empty text', () => {
    expect(Object.entries(strings).filter(([, text]) => !text.trim())).toEqual([]);
  });
});

it.each(Object.entries(STRINGS))('names the button of a new round as it is in %s', (_locale, t) => {
  expect(t.round_wait_title).toContain(t.round_new);
});

it('tells the stores and the phone about every language', () => {
  const { supportedLocales } = Object.fromEntries(expo.plugins.filter(Array.isArray))[
    'expo-localization'
  ];
  expect(supportedLocales).toEqual(Object.keys(STRINGS));
});
