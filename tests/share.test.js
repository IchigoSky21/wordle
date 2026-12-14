import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareHeader, scoreLabel, buildShareText, shareText } from '../js/share.js';

const C = 'correct', P = 'present', A = 'absent';

test('header mode harian dan mode tema', () => {
  assert.equal(shareHeader({ daily: true, dayNumber: 42, modeLabel: 'Mudah' }), 'Kata Harian #42 · Mudah');
  assert.equal(shareHeader({ daily: false, categoryLabel: 'Kuliner' }), 'Latihan · Tema Kuliner');
});

test('skor menang dan kalah', () => {
  assert.equal(scoreLabel({ won: true, guessCount: 4, maxGuesses: 6 }), '4/6');
  assert.equal(scoreLabel({ won: false, guessCount: 6, maxGuesses: 6 }), 'X/6');
});

test('teks share dengan emoji normal', () => {
  const text = buildShareText({
    header: 'Kata Harian #42 · Mudah', score: '2/6',
    evaluations: [[A, P, A, A, A], [C, C, C, C, C]], url: 'https://contoh.id/',
  });
  assert.equal(text, 'Kata Harian #42 · Mudah 2/6\n⬛🟨⬛⬛⬛\n🟩🟩🟩🟩🟩\nhttps://contoh.id/');
});

test('teks share kontras tinggi memakai oranye dan biru', () => {
  const text = buildShareText({ header: 'H', score: '1/6', evaluations: [[C, P, A]], highContrast: true, url: 'u' });
  assert.equal(text, 'H 1/6\n🟧🟦⬛\nu');
});

test('shareText memakai navigator.share jika ada', async () => {
  let shared = null;
  const nav = { share: async (d) => { shared = d.text; } };
  assert.equal(await shareText('halo', nav), 'shared');
  assert.equal(shared, 'halo');
});

test('shareText: dibatalkan pengguna', async () => {
  const nav = { share: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); } };
  assert.equal(await shareText('halo', nav), 'cancelled');
});

test('shareText fallback ke clipboard, lalu manual', async () => {
  let copied = null;
  const nav = {
    share: async () => { throw new Error('NotAllowed'); },
    clipboard: { writeText: async (t) => { copied = t; } },
  };
  assert.equal(await shareText('halo', nav), 'copied');
  assert.equal(copied, 'halo');
  assert.equal(await shareText('halo', {}), 'manual');
});

test('header latihan di mode harian memakai nama mode', () => {
  assert.equal(shareHeader({ daily: false, modeLabel: 'Sulit' }), 'Latihan · Sulit');
});
