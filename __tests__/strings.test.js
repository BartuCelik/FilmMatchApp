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
