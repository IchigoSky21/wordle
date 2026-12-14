import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeAnswers } from '../js/words.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const LENGTHS = { mudah: [5, 5], sulit: [7, 8], imbuhan: [7, 9] };
const valid = Object.fromEntries([5, 6, 7, 8, 9].map((n) => [n, new Set(read(`valid-${n}.json`))]));

for (const [mode, [min, max]] of Object.entries(LENGTHS)) {
  test(`answers-${mode}.json valid`, () => {
    const answers = decodeAnswers(read(`answers-${mode}.json`));
    assert.ok(answers.length >= 300, `terlalu sedikit jawaban: ${answers.length}`);
    const seen = new Set();
    for (const { word, root, affix } of answers) {
      assert.match(word, /^[a-z]+$/);
      assert.ok(word.length >= min && word.length <= max, `${word}: panjang salah`);
      assert.ok(valid[word.length].has(word), `${word} tidak ada di valid-${word.length}`);
      assert.ok(!seen.has(word), `duplikat: ${word}`);
      seen.add(word);
      if (mode === 'imbuhan') {
        assert.match(root, /^[a-z]+$/);
        assert.ok(affix.includes('-'), `${word}: label imbuhan aneh "${affix}"`);
      }
    }
  });
}

test('tema.json valid', () => {
  const tema = read('tema.json');
  for (const [cat, words] of Object.entries(tema)) {
    assert.ok(words.length >= 50, `${cat}: kurang dari 50 kata`);
    assert.equal(new Set(words).size, words.length, `${cat}: ada duplikat`);
    for (const w of words) {
      assert.match(w, /^[a-z]{5,8}$/, `${cat}: "${w}" harus 5-8 huruf a-z`);
      assert.ok(valid[w.length].has(w), `${cat}: ${w} tidak ada di valid-${w.length}`);
    }
  }
});
