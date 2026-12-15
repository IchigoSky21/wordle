import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStore, statsKey, emptyStats, loadStats, saveStats, recordResult, effectiveStreak,
  loadProgress, saveProgress, loadSettings, saveSettings, DEFAULT_SETTINGS,
} from '../js/stats.js';

function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}
const brokenStorage = {
  getItem() { throw new Error('denied'); },
  setItem() { throw new Error('QuotaExceededError'); },
  removeItem() {},
};

test('menang pertama kali', () => {
  const s = recordResult(emptyStats(), { day: 10, won: true, guessCount: 3 });
  assert.equal(s.played, 1);
  assert.equal(s.wins, 1);
  assert.equal(s.currentStreak, 1);
  assert.equal(s.maxStreak, 1);
  assert.deepEqual(s.dist, [0, 0, 1, 0, 0, 0]);
  assert.equal(s.lastWonDay, 10);
});

test('streak naik pada hari berturut-turut, reset ke 1 setelah ada jeda', () => {
  let s = recordResult(emptyStats(), { day: 10, won: true, guessCount: 3 });
  s = recordResult(s, { day: 11, won: true, guessCount: 4 });
  assert.equal(s.currentStreak, 2);
  s = recordResult(s, { day: 13, won: true, guessCount: 2 });
  assert.equal(s.currentStreak, 1);
  assert.equal(s.maxStreak, 2);
});

test('kalah mereset streak dan tetap menghitung dimainkan', () => {
  let s = recordResult(emptyStats(), { day: 10, won: true, guessCount: 3 });
  s = recordResult(s, { day: 11, won: false, guessCount: 6 });
  assert.equal(s.currentStreak, 0);
  assert.equal(s.played, 2);
  assert.equal(s.wins, 1);
});

test('hari yang sama tidak dicatat dua kali', () => {
  const s1 = recordResult(emptyStats(), { day: 10, won: true, guessCount: 3 });
  const s2 = recordResult(s1, { day: 10, won: true, guessCount: 1 });
  assert.equal(s2, s1);
});

test('recordResult tidak memutasi input', () => {
  const base = emptyStats();
  recordResult(base, { day: 1, won: true, guessCount: 1 });
  assert.deepEqual(base, emptyStats());
});

test('effectiveStreak menjadi 0 jika kemarin tidak menang', () => {
  let s = recordResult(emptyStats(), { day: 10, won: true, guessCount: 3 });
  s = recordResult(s, { day: 11, won: true, guessCount: 3 });
  assert.equal(effectiveStreak(s, 12), 2);
  assert.equal(effectiveStreak(s, 13), 0);
  assert.equal(effectiveStreak(emptyStats(), 5), 0);
});

test('save dan load statistik bolak-balik', () => {
  const store = createStore(memoryStorage());
  const s = recordResult(emptyStats(), { day: 3, won: true, guessCount: 5 });
  assert.equal(saveStats(store, 'mudah', s), true);
  assert.deepEqual(loadStats(store, 'mudah'), s);
  assert.deepEqual(loadStats(store, 'sulit'), emptyStats());
});

test('JSON korup atau bentuk salah diganti default', () => {
  const raw = memoryStorage();
  const store = createStore(raw);
  raw.setItem(statsKey('mudah'), '{rusak');
  assert.deepEqual(loadStats(store, 'mudah'), emptyStats());
  raw.setItem(statsKey('mudah'), '{"played":"x","dist":[1]}');
  assert.deepEqual(loadStats(store, 'mudah'), emptyStats());
});

test('storage tidak tersedia: no-op tanpa error', () => {
  for (const storage of [brokenStorage, undefined]) {
    const store = createStore(storage);
    assert.equal(store.available, false);
    assert.deepEqual(loadStats(store, 'mudah'), emptyStats());
    assert.equal(saveStats(store, 'mudah', emptyStats()), false);
  }
});

test('progres hanya dipulihkan untuk hari yang sama', () => {
  const store = createStore(memoryStorage());
  const game = { answer: 'rumah', maxGuesses: 6, guesses: ['harum'], evaluations: [['present']], status: 'playing' };
  saveProgress(store, 'mudah', 5, game);
  assert.deepEqual(loadProgress(store, 'mudah', 5), game);
  assert.equal(loadProgress(store, 'mudah', 6), null);
  assert.equal(loadProgress(store, 'sulit', 5), null);
});

test('pengaturan memakai default dan bisa disimpan', () => {
  const store = createStore(memoryStorage());
  assert.deepEqual(loadSettings(store), DEFAULT_SETTINGS);
  saveSettings(store, { theme: 'dark', highContrast: true });
  assert.deepEqual(loadSettings(store), { theme: 'dark', highContrast: true, keyboard: 'game' });
  saveSettings(store, { theme: 'light', highContrast: false, keyboard: 'native' });
  assert.equal(loadSettings(store).keyboard, 'native');
});
