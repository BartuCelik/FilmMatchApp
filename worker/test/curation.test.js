import test from 'node:test';
import assert from 'node:assert/strict';
import {
  curatorSystem,
  pickSignals,
  parsePicks,
  toPoolItem,
  finalizePool,
  minVotesFor,
  parseFavorite,
  isFavorite,
} from '../src/curation.js';

test('pickSignals clamps input and fills defaults', () => {
  assert.deepEqual(
    pickSignals({
      vibes: ['laughter', 3, 'thrill'],
      moodText: '  gerilim  ',
      taste: 'popular',
      favoriteFilm: ' Heat ',
      redLines: ['horror', 3],
    }),
    {
      vibes: ['laughter', 'thrill'],
      moodText: 'gerilim',
      taste: 'popular',
      favoriteFilm: 'Heat',
      redLines: ['horror'],
      redLinesText: '',
    },
  );
  assert.equal(pickSignals(null).taste, 'mixed');
  assert.equal(pickSignals({ taste: 'weird' }).taste, 'mixed');
});

test('pickSignals caps the length of each vibe and red line', () => {
  const { vibes, redLines } = pickSignals({
    vibes: ['v'.repeat(5000)],
    redLines: ['r'.repeat(5000)],
  });
  assert.equal(vibes[0].length, 60);
  assert.equal(redLines[0].length, 60);
});

test('the prompt explains every answer the model receives', () => {
  const prompt = curatorSystem('tr');
  for (const field of Object.keys(pickSignals({}))) {
    assert.ok(prompt.includes(`\n- ${field}: `), field);
  }
});

test('minVotesFor uses each viewer threshold and the looser one for common picks', () => {
  const signals = { userA: { taste: 'popular' }, userB: { taste: 'arthouse' } };
  assert.equal(minVotesFor('userA', signals), 1500);
  assert.equal(minVotesFor('userB', signals), 50);
  assert.equal(minVotesFor('common', signals), 50);
  assert.equal(
    minVotesFor('common', { userA: { taste: 'popular' }, userB: { taste: 'popular' } }),
    1500,
  );
});

test('parsePicks drops invalid and duplicate entries', () => {
  const picks = parsePicks(
    JSON.stringify({
      movies: [
        { originalTitle: 'Inception', year: 2010, source: 'common', reason: 'r' },
        { originalTitle: 'inception', year: 2010, source: 'userA', reason: 'dup' },
        { originalTitle: '', year: 2000, source: 'common', reason: 'x' },
        { originalTitle: 'Heat', year: 1995, source: 'nobody', reason: 'x' },
      ],
    }),
  );
  assert.deepEqual(picks, [
    { originalTitle: 'Inception', year: 2010, source: 'common', reason: 'r' },
  ]);
  assert.throws(() => parsePicks('{"nope":1}'));
});

test('parsePicks extracts JSON from fenced text', () => {
  const text =
    'Here you go:\n```json\n{"movies":[{"originalTitle":"Heat","year":1995,"source":"common","reason":"x"}]}\n```';
  assert.equal(parsePicks(text)[0].originalTitle, 'Heat');
});

test('toPoolItem builds client-compatible item', () => {
  const item = toPoolItem(
    { originalTitle: 'Inception', source: 'common', reason: 'r' },
    {
      id: 27205,
      title: 'Başlangıç',
      overview: 'o',
      poster_path: '/p.jpg',
      vote_average: 8.4,
      genre_ids: [878],
    },
  );
  assert.equal(item.id, 'movie-27205');
  assert.equal(item.image, 'https://image.tmdb.org/t/p/w500/p.jpg');
  assert.equal(item.title, 'Başlangıç');
  assert.deepEqual(item.genreIds, [878]);
});

test('parsePicks throws clear error when no JSON', () => {
  assert.throws(() => parsePicks('sorry'), /contains no JSON/);
});

test('finalizePool dedupes, caps at 8 and rejects tiny pools', () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ tmdbId: i % 9, source: 'common' }));
  const pool = finalizePool(items);
  assert.equal(pool.length, 8);
  assert.equal(new Set(pool.map((p) => p.tmdbId)).size, 8);
  assert.throws(() => finalizePool([{ tmdbId: 1 }, { tmdbId: 2 }]));
});

test('finalizePool keeps the 2/2/4 source balance when there are extras', () => {
  const mk = (source, n, start) =>
    Array.from({ length: n }, (_, i) => ({ tmdbId: start + i, source }));
  const pool = finalizePool([...mk('userA', 3, 0), ...mk('userB', 3, 10), ...mk('common', 6, 20)]);
  const count = (s) => pool.filter((p) => p.source === s).length;
  assert.deepEqual([count('userA'), count('userB'), count('common')], [2, 2, 4]);
});

test('finalizePool tops up from fallback items, most voted first', () => {
  const accepted = [1, 2, 3].map((id) => ({ tmdbId: id, source: 'common' }));
  const fallback = [
    { tmdbId: 7, source: 'common', voteCount: 10 },
    { tmdbId: 8, source: 'common', voteCount: 900 },
  ];
  const pool = finalizePool(accepted, fallback);
  assert.equal(pool.length, 4);
  assert.ok(pool.some((p) => p.tmdbId === 8));
  assert.ok(!pool.some((p) => p.tmdbId === 7));
});

test('minVotesFor asks for fewer votes in other languages and never fewer in English', () => {
  const signals = { userA: { taste: 'popular' }, userB: { taste: 'arthouse' } };
  assert.equal(minVotesFor('userA', signals, 'en'), 1500);
  assert.equal(minVotesFor('userB', signals, 'en'), 50);
  assert.equal(minVotesFor('userA', signals, 'fr'), 300);
  assert.equal(minVotesFor('userA', signals, 'tr'), 75);
  assert.equal(minVotesFor('userB', signals, 'tr'), 20);
});

test('parseFavorite reads every form the app writes', () => {
  assert.deepEqual(parseFavorite('Vizontele (2001)'), { titles: ['Vizontele'], year: 2001 });
  assert.deepEqual(parseFavorite('İyi, Kötü ve Çirkin (Il buono, il brutto, il cattivo, 1966)'), {
    titles: ['İyi, Kötü ve Çirkin', 'Il buono, il brutto, il cattivo'],
    year: 1966,
  });
  assert.deepEqual(parseFavorite('hababam'), { titles: ['hababam'], year: null });
});

test('isFavorite matches the id, or the title and year', () => {
  const heat = {
    id: 1,
    title: 'Büyük Hesaplaşma',
    original_title: 'Heat',
    release_date: '1995-12-15',
  };
  assert.ok(isFavorite(heat, { id: 1, titles: ['x'], year: null }));
  assert.ok(isFavorite(heat, { titles: ['heat'], year: null }));
  assert.ok(isFavorite(heat, { titles: ['Heat'], year: 1995 }));
  assert.ok(!isFavorite(heat, { titles: ['Heat'], year: 1986 }));
});

test('the prompt has favourite rules only when details are sent', () => {
  assert.ok(!curatorSystem('tr').includes('favoriteDetails'));
  assert.match(curatorSystem('tr', true), /favoriteDetails[^]*Red lines still come first/);
});
