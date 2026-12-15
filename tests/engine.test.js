import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateGuess, createGame, submitGuess, letterStates, normalizeTyped } from '../js/engine.js';

const C = 'correct', P = 'present', A = 'absent';
const WORDS = ['harum', 'makan', 'tidak', 'pergi', 'orang', 'waktu'];
const isValid = (w) => WORDS.includes(w);

test('semua huruf benar', () => {
  assert.deepEqual(evaluateGuess('rumah', 'rumah'), [C, C, C, C, C]);
});

test('semua huruf ada tapi posisinya salah', () => {
  assert.deepEqual(evaluateGuess('harum', 'rumah'), [P, P, P, P, P]);
});

test('huruf ganda: aaaaa vs makan hanya menandai dua a yang benar', () => {
  assert.deepEqual(evaluateGuess('aaaaa', 'makan'), [A, C, A, C, A]);
});

test('huruf ganda: kakak vs makan', () => {
  assert.deepEqual(evaluateGuess('kakak', 'makan'), [A, C, C, C, A]);
});

test('huruf ganda: kuning tidak melebihi sisa huruf di jawaban', () => {
  assert.deepEqual(evaluateGuess('nanas', 'makan'), [P, C, A, C, A]);
});

test('kata 9 huruf', () => {
  assert.deepEqual(evaluateGuess('pelajaran', 'pelajaran'), new Array(9).fill(C));
});

test('panjang berbeda melempar RangeError', () => {
  assert.throws(() => evaluateGuess('rumah', 'pelajaran'), RangeError);
});

test('menang di tebakan pertama, input huruf besar dinormalisasi', () => {
  const { state, error } = submitGuess(createGame({ answer: 'rumah', maxGuesses: 6 }), 'RUMAH', isValid);
  assert.equal(error, undefined);
  assert.equal(state.status, 'won');
  assert.deepEqual(state.guesses, ['rumah']);
});

test('too-short tidak mengubah state', () => {
  const game = createGame({ answer: 'rumah', maxGuesses: 6 });
  const res = submitGuess(game, 'rum', isValid);
  assert.equal(res.error, 'too-short');
  assert.equal(res.state, game);
});

test('not-in-list menolak kata yang tidak valid', () => {
  const res = submitGuess(createGame({ answer: 'rumah', maxGuesses: 6 }), 'xxxxx', isValid);
  assert.equal(res.error, 'not-in-list');
});

test('kalah setelah 6 tebakan, lalu game-over', () => {
  let game = createGame({ answer: 'rumah', maxGuesses: 6 });
  for (const w of WORDS) game = submitGuess(game, w, isValid).state;
  assert.equal(game.status, 'lost');
  assert.equal(game.guesses.length, 6);
  assert.equal(submitGuess(game, 'rumah', isValid).error, 'game-over');
});

test('state immutable dan bisa diserialisasi JSON', () => {
  const game = createGame({ answer: 'rumah', maxGuesses: 6 });
  const { state } = submitGuess(game, 'harum', isValid);
  assert.equal(game.guesses.length, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(state)), state);
});

test('letterStates memilih status terbaik per huruf', () => {
  const { state } = submitGuess(createGame({ answer: 'makan', maxGuesses: 6 }), 'nanas', () => true);
  assert.deepEqual(letterStates(state), { n: P, a: C, s: A });
});

test('normalizeTyped membersihkan input keyboard HP', () => {
  assert.equal(normalizeTyped('Ru mah', 5), 'rumah');
  assert.equal(normalizeTyped('RUMAHKU', 5), 'rumah');
  assert.equal(normalizeTyped('café1', 9), 'cafe');
  assert.equal(normalizeTyped('', 5), '');
});
