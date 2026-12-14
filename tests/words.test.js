import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeWord, decodeWord, decodeAnswers, loadAnswers, loadValidSet } from '../js/words.js';

test('vektor encode cocok dengan pipeline Python', () => {
  assert.equal(encodeWord('makan'), 'BgAfAAY=');
  assert.equal(encodeWord('berjalan'), 'CQQGCwkNEwc=');
});

test('encode lalu decode menghasilkan kata semula', () => {
  for (const w of ['rumah', 'pelajaran', 'a', 'kataharianku']) assert.equal(decodeWord(encodeWord(w)), w);
});

test('decodeAnswers mendukung format string dan objek imbuhan', () => {
  assert.deepEqual(decodeAnswers(['BgAfAAY=']), [{ word: 'makan' }]);
  assert.deepEqual(
    decodeAnswers([{ w: encodeWord('berjalan'), r: encodeWord('jalan'), a: 'ber-' }]),
    [{ word: 'berjalan', root: 'jalan', affix: 'ber-' }],
  );
});

function fakeFetch(files) {
  return async (path) => (path in files
    ? { ok: true, status: 200, json: async () => files[path] }
    : { ok: false, status: 404, json: async () => null });
}

test('loadAnswers dan loadValidSet membaca dari data/', async () => {
  const f = fakeFetch({ 'data/answers-mudah.json': ['BgAfAAY='], 'data/valid-5.json': ['makan', 'rumah'] });
  assert.deepEqual(await loadAnswers('mudah', f), [{ word: 'makan' }]);
  const valid = await loadValidSet(5, f);
  assert.ok(valid.has('rumah'));
});

test('file tidak ditemukan melempar error yang jelas', async () => {
  await assert.rejects(loadAnswers('sulit', fakeFetch({})), /Gagal memuat data\/answers-sulit\.json/);
});
