# Kata Harian (Wordle Indonesia) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun game tebak kata Bahasa Indonesia berbentuk situs statis. Isinya mode harian Mudah/Sulit/Imbuhan, mode latihan Tema, statistik di localStorage, dan share emoji serta PNG. Situs di-deploy ke GitHub Pages.

**Architecture:**
- Vanilla JS ES modules, tanpa build step.
- Logika murni (`engine`, `daily`, `stats`, `words`, `share`) tidak menyentuh DOM, sehingga bisa dites dengan `node --test`.
- `ui.js` merender tampilan. `main.js` menyambungkan semuanya.
- Daftar kata dibangun sekali secara lokal oleh skrip Python dari FrequencyWords (CC-BY-SA-4.0), direview manual lewat CSV, lalu disimpan sebagai JSON di `data/`.

**Tech Stack:** HTML/CSS/JS (ES2022 modules), Node 22 `node:test` untuk tes JS, Python 3 (stdlib saja) untuk pipeline data, GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-14-wordle-indonesia-design.md`

**Konvensi:** Setiap blok kode yang membuat file diberi label `file=<path>` di baris fence-nya.

## Global Constraints

- Tanpa dependensi runtime dan tanpa npm dependency. Tidak ada build step; situs disajikan apa adanya dari root branch `main`.
- Tes JS dijalankan dengan `npm test` (`node --test`). Tes Python dijalankan dengan `python3 -m unittest discover -s tools`.
- Zona waktu harian: `Asia/Jakarta` (WIB). Format tanggal: `YYYY-MM-DD`.
- Prefix kunci localStorage: `kataid:v1`.
- Jumlah percobaan: 6 untuk semua mode.
- Panjang kata: Mudah 5, Sulit 7–8, Imbuhan 7–9, Tema 5–8. Papan maksimal 9 kolom.
- Kunci XOR: `kataharian`. Vektor uji: `makan` → `BgAfAAY=`, `berjalan` → `CQQGCwkNEwc=`.
- Seed acak jawaban: `20261214`, dengan Random terpisah untuk tiap mode (`f"{seed}-{mode}"`).
- Lisensi: data kata CC-BY-SA-4.0 dengan atribusi ke `hermitdave/FrequencyWords`; kode MIT.
- `EPOCH_DATE` di `js/config.js` adalah tanggal rilis publik pertama dan **tidak boleh diubah setelah rilis**.
- Semua teks UI berbahasa Indonesia.
- Gambar share PNG tidak memuat huruf, supaya tidak membocorkan jawaban.

**Penyimpangan kecil dari spec:** `isValid` dipindah dari `createGame` menjadi parameter ketiga `submitGuess(state, guess, isValid)`. Alasannya, state permainan harus tetap berupa data murni yang bisa diserialisasi ke JSON, dan itu syarat spec untuk menyimpan progres.

## Struktur file

| File | Tanggung jawab |
|---|---|
| `package.json` | `"type": "module"` dan skrip `test` |
| `js/config.js` | Konstanta: epoch, kunci XOR, mode, URL, prefix storage |
| `js/engine.js` | Evaluasi tebakan, state permainan, status huruf di keyboard |
| `js/daily.js` | Tanggal WIB → nomor hari → jawaban |
| `js/stats.js` | Wrapper storage yang aman, statistik, streak, progres, pengaturan |
| `js/words.js` | Encode/decode XOR+base64, fetch file data (dengan cache) |
| `js/share.js` | Teks share emoji, gambar PNG via canvas, alur share dan fallback |
| `js/ui.js` | Render papan, keyboard, toast, statistik, hasil |
| `js/main.js` | State aplikasi, alur mode, input, wiring event |
| `index.html`, `css/style.css` | Markup dan gaya |
| `tools/build_wordlist.py` | Pipeline kandidat → CSV review → JSON |
| `tools/test_build_wordlist.py` | Tes pipeline |
| `tools/blocklist.txt` | Kata kasar dan kata/nama asing yang dibuang |
| `data/tema.json` | Daftar kata kurasi untuk mode Tema |
| `data/*.json` (hasil build) | `answers-{mode}.json`, `valid-{5..9}.json` |
| `tests/*.test.js` | Tes engine, daily, stats, words, share, data |

---

### Task 1: Scaffold, config, dan engine

**Files:**
- Create: `package.json`, `.gitignore`, `js/config.js`, `js/engine.js`
- Test: `tests/engine.test.js`

**Interfaces:**
- Produces:
  - `config.js`: `EPOCH_DATE: string`, `XOR_KEY: string`, `MAX_GUESSES: number`, `SITE_URL: string`, `STORAGE_PREFIX: string`, `MODES: {[mode]: {label, daily}}`, `TEMA_LABELS: {[key]: string}`
  - `engine.js`:
    - `evaluateGuess(guess: string, answer: string): Array<'correct'|'present'|'absent'>`
    - `createGame({answer, maxGuesses}): GameState`, dengan `GameState = {answer, maxGuesses, guesses: string[], evaluations: string[][], status: 'playing'|'won'|'lost'}`
    - `submitGuess(state, guess, isValid: (w)=>boolean): {state, error?: 'too-short'|'not-in-list'|'game-over'}`
    - `letterStates(state): {[letter]: status}`

- [ ] **Step 1: Buat scaffold**

```json file=package.json
{
  "name": "kata-harian",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test"
  }
}
```

```text file=.gitignore
tools/id_50k.txt
__pycache__/
.DS_Store
```

```js file=js/config.js
// Tanggal rilis publik pertama (WIB). JANGAN diubah setelah rilis: menggeser semua jadwal kata harian.
export const EPOCH_DATE = '2026-12-15';
export const XOR_KEY = 'kataharian';
export const MAX_GUESSES = 6;
export const SITE_URL = 'https://ichigosky21.github.io/wordle/';
export const STORAGE_PREFIX = 'kataid:v1';

export const MODES = {
  mudah: { label: 'Mudah', daily: true },
  sulit: { label: 'Sulit', daily: true },
  imbuhan: { label: 'Imbuhan', daily: true },
  tema: { label: 'Tema', daily: false },
};

export const TEMA_LABELS = { kuliner: 'Kuliner', daerah: 'Daerah', it: 'Istilah IT' };
```

- [ ] **Step 2: Tulis tes yang gagal**

```js file=tests/engine.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateGuess, createGame, submitGuess, letterStates } from '../js/engine.js';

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
```

- [ ] **Step 3: Jalankan tes, pastikan gagal**

Run: `npm test`
Expected: FAIL dengan `Cannot find module '.../js/engine.js'`

- [ ] **Step 4: Implementasi engine**

```js file=js/engine.js
export function evaluateGuess(guess, answer) {
  if (guess.length !== answer.length) throw new RangeError('Panjang tebakan dan jawaban berbeda');
  const result = new Array(answer.length).fill('absent');
  const remaining = new Map();
  // Lintasan 1: huruf di posisi benar; hitung sisa huruf jawaban.
  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) result[i] = 'correct';
    else remaining.set(answer[i], (remaining.get(answer[i]) ?? 0) + 1);
  }
  // Lintasan 2: kuning hanya selama huruf itu masih tersisa (menangani huruf ganda).
  for (let i = 0; i < answer.length; i++) {
    if (result[i] === 'correct') continue;
    const left = remaining.get(guess[i]) ?? 0;
    if (left > 0) {
      result[i] = 'present';
      remaining.set(guess[i], left - 1);
    }
  }
  return result;
}

export function createGame({ answer, maxGuesses = 6 }) {
  return { answer, maxGuesses, guesses: [], evaluations: [], status: 'playing' };
}

export function submitGuess(state, guess, isValid) {
  if (state.status !== 'playing') return { state, error: 'game-over' };
  const word = guess.toLowerCase();
  if (word.length !== state.answer.length) return { state, error: 'too-short' };
  if (word !== state.answer && !isValid(word)) return { state, error: 'not-in-list' };
  const guesses = [...state.guesses, word];
  const evaluations = [...state.evaluations, evaluateGuess(word, state.answer)];
  const status = word === state.answer ? 'won' : guesses.length >= state.maxGuesses ? 'lost' : 'playing';
  return { state: { ...state, guesses, evaluations, status } };
}

const RANK = { absent: 1, present: 2, correct: 3 };

export function letterStates(state) {
  const out = {};
  state.guesses.forEach((guess, gi) => {
    [...guess].forEach((ch, i) => {
      const s = state.evaluations[gi][i];
      if (!out[ch] || RANK[s] > RANK[out[ch]]) out[ch] = s;
    });
  });
  return out;
}
```

- [ ] **Step 5: Jalankan tes, pastikan lulus**

Run: `npm test`
Expected: PASS, 13 tes lulus

- [ ] **Step 6: Commit**

```bash
git add package.json .gitignore js/config.js js/engine.js tests/engine.test.js
git commit -m "feat: add game engine with duplicate-letter handling"
```

---

### Task 2: Kata harian berbasis tanggal WIB

**Files:**
- Create: `js/daily.js`
- Test: `tests/daily.test.js`

**Interfaces:**
- Consumes: `EPOCH_DATE` dari `config.js`
- Produces:
  - `wibDateString(now?: Date): string` (`YYYY-MM-DD` dalam WIB)
  - `dayNumber(dateStr: string, epoch?: string): number` (minimal 1)
  - `dailyAnswer<T>(list: T[], n: number): T`

- [ ] **Step 1: Tulis tes yang gagal**

```js file=tests/daily.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wibDateString, dayNumber, dailyAnswer } from '../js/daily.js';

test('23:59 WIB masih tanggal yang sama, 00:00 WIB sudah berganti', () => {
  assert.equal(wibDateString(new Date('2026-12-14T16:59:59Z')), '2026-12-14');
  assert.equal(wibDateString(new Date('2026-12-14T17:00:00Z')), '2026-12-15');
});

test('waktu yang sama dari zona berbeda menghasilkan tanggal WIB yang sama', () => {
  const tokyo = new Date('2026-12-15T00:30:00+09:00');
  const london = new Date('2026-12-14T15:30:00Z');
  assert.equal(wibDateString(tokyo), '2026-12-14');
  assert.equal(wibDateString(london), '2026-12-14');
});

test('dayNumber dihitung dari epoch, mulai dari 1', () => {
  assert.equal(dayNumber('2026-12-15', '2026-12-15'), 1);
  assert.equal(dayNumber('2026-12-16', '2026-12-15'), 2);
  assert.equal(dayNumber('2027-01-01', '2026-12-15'), 18);
});

test('tanggal sebelum epoch dibulatkan ke #1', () => {
  assert.equal(dayNumber('2026-12-01', '2026-12-15'), 1);
});

test('pergantian tengah malam WIB menaikkan nomor hari', () => {
  const before = dayNumber(wibDateString(new Date('2026-12-15T16:59:00Z')), '2026-12-15');
  const after = dayNumber(wibDateString(new Date('2026-12-15T17:00:00Z')), '2026-12-15');
  assert.equal(after, before + 1);
});

test('dailyAnswer berputar (modulo) saat daftar habis', () => {
  const list = ['a', 'b', 'c'];
  assert.equal(dailyAnswer(list, 1), 'a');
  assert.equal(dailyAnswer(list, 3), 'c');
  assert.equal(dailyAnswer(list, 4), 'a');
});

test('dailyAnswer melempar error untuk daftar kosong', () => {
  assert.throws(() => dailyAnswer([], 1), /kosong/);
});
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**

Run: `npm test`
Expected: FAIL dengan `Cannot find module '.../js/daily.js'`

- [ ] **Step 3: Implementasi**

```js file=js/daily.js
import { EPOCH_DATE } from './config.js';

const DAY_MS = 86_400_000;
const wibFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function wibDateString(now = new Date()) {
  const p = Object.fromEntries(wibFormatter.formatToParts(now).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

function utcMidnight(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function dayNumber(dateStr, epoch = EPOCH_DATE) {
  return Math.max(1, Math.floor((utcMidnight(dateStr) - utcMidnight(epoch)) / DAY_MS) + 1);
}

export function dailyAnswer(list, n) {
  if (!list.length) throw new Error('Daftar jawaban kosong');
  return list[(n - 1) % list.length];
}
```

- [ ] **Step 4: Jalankan tes, pastikan lulus**

Run: `npm test`
Expected: PASS, semua tes engine dan daily lulus

- [ ] **Step 5: Commit**

```bash
git add js/daily.js tests/daily.test.js
git commit -m "feat: add WIB-based daily word selection"
```

---

### Task 3: Statistik, progres, dan pengaturan

**Files:**
- Create: `js/stats.js`
- Test: `tests/stats.test.js`

**Interfaces:**
- Consumes: `STORAGE_PREFIX` dari `config.js`, dan bentuk `GameState` dari Task 1
- Produces:
  - `createStore(storage): {available: boolean, read(key, fallback), write(key, value): boolean}`
  - `statsKey(mode)`, `progressKey(mode)`, `SETTINGS_KEY`
  - `emptyStats(): Stats`, dengan `Stats = {played, wins, currentStreak, maxStreak, dist: number[6], lastPlayedDay: number|null, lastWonDay: number|null}`
  - `loadStats(store, mode): Stats` dan `saveStats(store, mode, stats): boolean`
  - `recordResult(stats, {day, won, guessCount}): Stats`
  - `effectiveStreak(stats, today: number): number`
  - `loadProgress(store, mode, day): GameState|null` dan `saveProgress(store, mode, day, game): boolean`
  - `DEFAULT_SETTINGS = {theme: 'system', highContrast: false}`, `loadSettings(store)`, `saveSettings(store, settings)`

- [ ] **Step 1: Tulis tes yang gagal**

```js file=tests/stats.test.js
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
  assert.deepEqual(loadSettings(store), { theme: 'dark', highContrast: true });
});
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**

Run: `npm test`
Expected: FAIL dengan `Cannot find module '.../js/stats.js'`

- [ ] **Step 3: Implementasi**

```js file=js/stats.js
import { STORAGE_PREFIX } from './config.js';

export function createStore(storage) {
  let available = false;
  try {
    const probe = `${STORAGE_PREFIX}:probe`;
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    available = true;
  } catch {
    available = false;
  }
  return {
    available,
    read(key, fallback) {
      if (!available) return fallback;
      try {
        const raw = storage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    write(key, value) {
      if (!available) return false;
      try {
        storage.setItem(key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
  };
}

export const statsKey = (mode) => `${STORAGE_PREFIX}:stats:${mode}`;
export const progressKey = (mode) => `${STORAGE_PREFIX}:state:${mode}`;
export const SETTINGS_KEY = `${STORAGE_PREFIX}:settings`;

export function emptyStats() {
  return {
    played: 0, wins: 0, currentStreak: 0, maxStreak: 0,
    dist: [0, 0, 0, 0, 0, 0], lastPlayedDay: null, lastWonDay: null,
  };
}

const isCount = (n) => Number.isInteger(n) && n >= 0;

function isValidStats(s) {
  return !!s && typeof s === 'object'
    && ['played', 'wins', 'currentStreak', 'maxStreak'].every((k) => isCount(s[k]))
    && Array.isArray(s.dist) && s.dist.length === 6 && s.dist.every(isCount);
}

export function loadStats(store, mode) {
  const s = store.read(statsKey(mode), null);
  return isValidStats(s) ? s : emptyStats();
}

export function saveStats(store, mode, stats) {
  return store.write(statsKey(mode), stats);
}

export function recordResult(stats, { day, won, guessCount }) {
  if (stats.lastPlayedDay === day) return stats;
  const next = { ...stats, dist: [...stats.dist], played: stats.played + 1, lastPlayedDay: day };
  if (won) {
    next.wins += 1;
    next.dist[guessCount - 1] += 1;
    next.currentStreak = stats.lastWonDay === day - 1 ? stats.currentStreak + 1 : 1;
    next.maxStreak = Math.max(stats.maxStreak, next.currentStreak);
    next.lastWonDay = day;
  } else {
    next.currentStreak = 0;
  }
  return next;
}

export function effectiveStreak(stats, today) {
  return stats.lastWonDay !== null && stats.lastWonDay >= today - 1 ? stats.currentStreak : 0;
}

export function loadProgress(store, mode, day) {
  const saved = store.read(progressKey(mode), null);
  if (!saved || saved.day !== day || !saved.game || !Array.isArray(saved.game.guesses)) return null;
  return saved.game;
}

export function saveProgress(store, mode, day, game) {
  return store.write(progressKey(mode), { day, game });
}

export const DEFAULT_SETTINGS = { theme: 'system', highContrast: false };

export function loadSettings(store) {
  const s = store.read(SETTINGS_KEY, null);
  return { ...DEFAULT_SETTINGS, ...(s && typeof s === 'object' ? s : {}) };
}

export function saveSettings(store, settings) {
  return store.write(SETTINGS_KEY, settings);
}
```

- [ ] **Step 4: Jalankan tes, pastikan lulus**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add js/stats.js tests/stats.test.js
git commit -m "feat: add localStorage stats, streaks and progress"
```

---

### Task 4: Encoding kata dan pemuat data

**Files:**
- Create: `js/words.js`
- Test: `tests/words.test.js`

**Interfaces:**
- Consumes: `XOR_KEY` dari `config.js`
- Produces:
  - `encodeWord(word, key?): string` dan `decodeWord(encoded, key?): string`
  - `decodeAnswers(raw): Array<{word, root?, affix?}>`. Format `raw`:
    - `answers-mudah.json` dan `answers-sulit.json`: `string[]`
    - `answers-imbuhan.json`: `{w, r, a}[]`, dengan `w` dan `r` di-encode, `a` teks biasa
  - `loadAnswers(mode, fetchFn?)`, `loadValidSet(length, fetchFn?): Set<string>`, `loadTema(fetchFn?): {[kategori]: string[]}`

- [ ] **Step 1: Tulis tes yang gagal**

```js file=tests/words.test.js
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
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**

Run: `npm test`
Expected: FAIL dengan `Cannot find module '.../js/words.js'`

- [ ] **Step 3: Implementasi**

```js file=js/words.js
import { XOR_KEY } from './config.js';

function xor(text, key) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    out += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return out;
}

export function encodeWord(word, key = XOR_KEY) {
  return btoa(xor(word, key));
}

export function decodeWord(encoded, key = XOR_KEY) {
  return xor(atob(encoded), key);
}

export function decodeAnswers(raw) {
  return raw.map((item) => (typeof item === 'string'
    ? { word: decodeWord(item) }
    : { word: decodeWord(item.w), root: decodeWord(item.r), affix: item.a }));
}

const cache = new Map();
const defaultFetch = (...args) => fetch(...args);

async function fetchJSON(path, fetchFn) {
  if (cache.has(path)) return cache.get(path);
  const res = await fetchFn(path);
  if (!res.ok) throw new Error(`Gagal memuat ${path} (${res.status})`);
  const data = await res.json();
  cache.set(path, data);
  return data;
}

export async function loadAnswers(mode, fetchFn = defaultFetch) {
  return decodeAnswers(await fetchJSON(`data/answers-${mode}.json`, fetchFn));
}

export async function loadValidSet(length, fetchFn = defaultFetch) {
  return new Set(await fetchJSON(`data/valid-${length}.json`, fetchFn));
}

export async function loadTema(fetchFn = defaultFetch) {
  return fetchJSON('data/tema.json', fetchFn);
}
```

- [ ] **Step 4: Jalankan tes, pastikan lulus**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add js/words.js tests/words.test.js
git commit -m "feat: add word encoding and data loader"
```

---

### Task 5: Share emoji dan gambar

**Files:**
- Create: `js/share.js`
- Test: `tests/share.test.js`

**Interfaces:**
- Consumes: status evaluasi dari `engine.js` (`'correct'|'present'|'absent'`)
- Produces:
  - `EMOJI` dan `COLORS`, masing-masing berbentuk `{normal, high}`
  - `shareHeader({daily, dayNumber, modeLabel, categoryLabel}): string`
  - `scoreLabel({won, guessCount, maxGuesses}): string`
  - `buildShareText({header, score, evaluations, highContrast, url}): string`
  - `shareText(text, nav?): Promise<'shared'|'copied'|'manual'|'cancelled'>`
  - `drawShareImage(canvas, {header, score, dateLabel, evaluations, highContrast}): void`
  - `shareImage(canvas, filename, nav?): Promise<'shared'|'downloaded'|'cancelled'>`

- [ ] **Step 1: Tulis tes yang gagal**

```js file=tests/share.test.js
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
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**

Run: `npm test`
Expected: FAIL dengan `Cannot find module '.../js/share.js'`

- [ ] **Step 3: Implementasi**

```js file=js/share.js
export const EMOJI = {
  normal: { correct: '🟩', present: '🟨', absent: '⬛' },
  high: { correct: '🟧', present: '🟦', absent: '⬛' },
};

export const COLORS = {
  normal: { correct: '#538d4e', present: '#b59f3b', absent: '#3a3a3c' },
  high: { correct: '#f5793a', present: '#85c0f9', absent: '#3a3a3c' },
};

export function shareHeader({ daily, dayNumber, modeLabel, categoryLabel }) {
  return daily ? `Kata Harian #${dayNumber} · ${modeLabel}` : `Latihan · Tema ${categoryLabel}`;
}

export function scoreLabel({ won, guessCount, maxGuesses }) {
  return `${won ? guessCount : 'X'}/${maxGuesses}`;
}

export function buildShareText({ header, score, evaluations, highContrast = false, url }) {
  const set = highContrast ? EMOJI.high : EMOJI.normal;
  const grid = evaluations.map((row) => row.map((s) => set[s]).join('')).join('\n');
  return `${header} ${score}\n${grid}\n${url}`;
}

const isAbort = (e) => e?.name === 'AbortError';

export async function shareText(text, nav = globalThis.navigator) {
  try {
    if (nav?.share) {
      await nav.share({ text });
      return 'shared';
    }
  } catch (e) {
    if (isAbort(e)) return 'cancelled';
  }
  try {
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(text);
      return 'copied';
    }
  } catch {
    // jatuh ke mode manual
  }
  return 'manual';
}

export function drawShareImage(canvas, { header, score, dateLabel, evaluations, highContrast = false }) {
  const colors = highContrast ? COLORS.high : COLORS.normal;
  const cols = evaluations[0]?.length ?? 5;
  const W = 1080;
  const pad = 80;
  const gap = 16;
  const tile = Math.min(120, Math.floor((W - pad * 2 - gap * (cols - 1)) / cols));
  const gridW = cols * tile + (cols - 1) * gap;
  const top = 280;
  const H = top + evaluations.length * (tile + gap) + 140;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#121213';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(header, W / 2, 130);
  ctx.font = '48px system-ui, sans-serif';
  ctx.fillText(score, W / 2, 200);

  const left = (W - gridW) / 2;
  evaluations.forEach((row, r) => row.forEach((s, c) => {
    ctx.fillStyle = colors[s];
    ctx.fillRect(left + c * (tile + gap), top + r * (tile + gap), tile, tile);
  }));

  ctx.fillStyle = '#9a9a9a';
  ctx.font = '36px system-ui, sans-serif';
  ctx.fillText(dateLabel, W / 2, H - 60);
}

export async function shareImage(canvas, filename, nav = globalThis.navigator) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const file = new File([blob], filename, { type: 'image/png' });
  try {
    if (nav?.canShare?.({ files: [file] })) {
      await nav.share({ files: [file] });
      return 'shared';
    }
  } catch (e) {
    if (isAbort(e)) return 'cancelled';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return 'downloaded';
}
```

- [ ] **Step 4: Jalankan tes, pastikan lulus**

Run: `npm test`
Expected: PASS. `drawShareImage` dan `shareImage` butuh DOM, jadi keduanya dicek manual di Task 8.

- [ ] **Step 5: Commit**

```bash
git add js/share.js tests/share.test.js
git commit -m "feat: add emoji and PNG share"
```

---

### Task 6: Pipeline daftar kata (kandidat → CSV review)

**Files:**
- Create: `tools/build_wordlist.py`, `tools/blocklist.txt`, `data/tema.json`, `data/LICENSE-DATA`
- Test: `tools/test_build_wordlist.py`

**Interfaces:**
- Produces (Python):
  - `encode(word) -> str`, hasilnya identik dengan `encodeWord` di JS
  - `has_particle(word, roots) -> bool`
  - `analyze(word, roots) -> (root, label) | None`
  - `affix_label(prefix, suffix) -> str`, contohnya `'ber-'`, `'-an'`, `'per-…-an'`
  - `select_candidates(freq, blocklist) -> {mode: [(kata, frekuensi, akar, imbuhan)]}`
  - `build_outputs(freq, blocklist, tema, approved) -> {filename: data}`
- Format CSV: `tools/review-{mudah|sulit|imbuhan}.csv` dengan kolom `kata,frekuensi,akar,imbuhan,setuju`. Sebuah baris dianggap disetujui jika kolom `setuju` berisi `y`, `ya`, `x`, atau `1`.

- [ ] **Step 1: Tulis tes yang gagal**

```python file=tools/test_build_wordlist.py
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_wordlist import encode, analyze, has_particle, affix_label, select_candidates, build_outputs  # noqa: E402

ROOTS = {'makan', 'jalan', 'tulis', 'kirim', 'pakai', 'sapu', 'main', 'pelajar', 'rumah', 'sekolah', 'dengan', 'pikir'}


class EncodeTest(unittest.TestCase):
    def test_vectors_match_js(self):
        self.assertEqual(encode('makan'), 'BgAfAAY=')
        self.assertEqual(encode('berjalan'), 'CQQGCwkNEwc=')


class AnalyzeTest(unittest.TestCase):
    def test_suffix(self):
        self.assertEqual(analyze('makanan', ROOTS), ('makan', '-an'))

    def test_prefix(self):
        self.assertEqual(analyze('berjalan', ROOTS), ('jalan', 'ber-'))

    def test_nasal_assimilation(self):
        self.assertEqual(analyze('menulis', ROOTS), ('tulis', 'me-'))
        self.assertEqual(analyze('mengirim', ROOTS), ('kirim', 'me-'))
        self.assertEqual(analyze('memakai', ROOTS), ('pakai', 'me-'))
        self.assertEqual(analyze('menyapu', ROOTS), ('sapu', 'me-'))

    def test_confix(self):
        self.assertEqual(analyze('perjalanan', ROOTS), ('jalan', 'per-…-an'))

    def test_not_affixed(self):
        self.assertIsNone(analyze('pelangi', ROOTS))
        self.assertIsNone(analyze('jalan', ROOTS))

    def test_particles(self):
        self.assertTrue(has_particle('rumahnya', ROOTS))
        self.assertFalse(has_particle('sekolah', ROOTS))
        self.assertFalse(has_particle('langkah', ROOTS))

    def test_clitics(self):
        self.assertTrue(has_particle('denganmu', ROOTS))
        self.assertTrue(has_particle('rumahku', ROOTS))
        self.assertTrue(has_particle('kupikir', ROOTS))
        self.assertFalse(has_particle('buku', ROOTS))

    def test_affix_label(self):
        self.assertEqual(affix_label('ber', ''), 'ber-')
        self.assertEqual(affix_label('', 'an'), '-an')
        self.assertEqual(affix_label('ke', 'an'), 'ke-…-an')


class CandidatesTest(unittest.TestCase):
    # Urut frekuensi menurun, seperti file korpus. 'sepert' = typo langka (di bawah ROOT_MIN_COUNT).
    FREQ = [('makan', 4000), ('rumah', 3900), ('jalan', 3800), ('seperti', 3500), ('milik', 3000),
            ('dengan', 2500), ('berjalan', 2000), ('memiliki', 1900), ('jembatan', 1500),
            ('rumahnya', 900), ('denganmu', 800), ('bangsat', 500), ('sepert', 60)]

    def test_select_candidates(self):
        out = select_candidates(self.FREQ, {'bangsat'})
        words = {m: [r[0] for r in rows] for m, rows in out.items()}
        self.assertEqual(words['mudah'], ['makan', 'rumah', 'jalan', 'milik'])
        self.assertEqual(words['imbuhan'], ['berjalan', 'memiliki'])
        self.assertEqual(words['sulit'], ['seperti', 'jembatan'])
        self.assertEqual(out['imbuhan'][0][2:], ('jalan', 'ber-'))
        self.assertEqual(out['imbuhan'][1][2:], ('milik', 'me-…-i'))

    def test_build_outputs(self):
        approved = {
            'mudah': [{'kata': 'makan'}, {'kata': 'rumah'}],
            'sulit': [{'kata': 'jembatan'}],
            'imbuhan': [{'kata': 'berjalan', 'akar': 'jalan', 'imbuhan': 'ber-'}],
        }
        out = build_outputs(self.FREQ, {'bangsat'}, {'kuliner': ['rendang']}, approved)
        self.assertEqual(sorted(out['answers-mudah.json']), sorted([encode('makan'), encode('rumah')]))
        self.assertEqual(out['answers-imbuhan.json'], [{'w': encode('berjalan'), 'r': encode('jalan'), 'a': 'ber-'}])
        self.assertIn('rendang', out['valid-7.json'])
        self.assertIn('jembatan', out['valid-8.json'])
        self.assertNotIn('bangsat', out['valid-7.json'])

    def test_build_outputs_rejects_wrong_length(self):
        approved = {'mudah': [{'kata': 'jembatan'}], 'sulit': [], 'imbuhan': []}
        with self.assertRaises(ValueError):
            build_outputs(self.FREQ, set(), {}, approved)


if __name__ == '__main__':
    unittest.main()
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**

Run: `python3 -m unittest discover -s tools -v`
Expected: FAIL dengan `ModuleNotFoundError: No module named 'build_wordlist'`

- [ ] **Step 3: Implementasi pipeline**

```python file=tools/build_wordlist.py
"""Bangun daftar kata Kata Harian dari FrequencyWords (CC-BY-SA-4.0).

Pemakaian:
  curl -L -o tools/id_50k.txt https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/id/id_50k.txt
  python3 tools/build_wordlist.py candidates   # tulis tools/review-*.csv
  # isi kolom 'setuju' dengan y untuk kata yang layak jadi jawaban
  python3 tools/build_wordlist.py build        # tulis data/answers-*.json dan data/valid-*.json
  python3 tools/build_wordlist.py build --auto-approve   # HANYA untuk development
"""
import argparse
import base64
import csv
import json
import random
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOLS = ROOT / 'tools'
DATA = ROOT / 'data'
FREQ_FILE = TOOLS / 'id_50k.txt'

XOR_KEY = 'kataharian'
SHUFFLE_SEED = 20261214
CANDIDATE_LIMIT = 2500
MIN_ROOT = 4
ROOT_MIN_COUNT = 200  # akar harus cukup sering muncul; menyaring typo subtitle seperti 'sepert'
WORD_RE = re.compile(r'^[a-z]+$')
PARTICLES = ('nya', 'lah', 'kah', 'pun', 'ku', 'mu')  # partikel dan klitik akhir
CLITIC_PREFIXES = ('ku', 'kau')
MODE_LENGTHS = {'mudah': (5, 5), 'sulit': (7, 8), 'imbuhan': (7, 9)}
APPROVE_VALUES = {'y', 'ya', 'x', '1'}

# (bentuk awalan di kata, label kanonik, huruf awal akar yang luluh)
PREFIXES = [
    ('meng', 'me', ['', 'k']), ('meny', 'me', ['s']), ('mem', 'me', ['', 'p']),
    ('men', 'me', ['', 't']), ('me', 'me', ['']),
    ('peng', 'pe', ['', 'k']), ('peny', 'pe', ['s']), ('pem', 'pe', ['', 'p']),
    ('pen', 'pe', ['', 't']), ('per', 'per', ['']), ('pe', 'pe', ['']),
    ('ber', 'ber', ['']), ('ter', 'ter', ['']), ('di', 'di', ['']),
    ('ke', 'ke', ['']), ('se', 'se', ['']),
]
SUFFIXES = ['kan', 'an', 'i']


def encode(word, key=XOR_KEY):
    data = bytes(ord(c) ^ ord(key[i % len(key)]) for i, c in enumerate(word))
    return base64.b64encode(data).decode('ascii')


def affix_label(prefix, suffix):
    if prefix and suffix:
        return f'{prefix}-…-{suffix}'
    return f'{prefix}-' if prefix else f'-{suffix}'


def has_particle(word, roots):
    """True jika word = akar + partikel/klitik (rumahnya, denganmu) atau klitik + akar (kupikir)."""
    if any(word.endswith(p) and word[:-len(p)] in roots for p in PARTICLES):
        return True
    return any(word.startswith(p) and word[len(p):] in roots for p in CLITIC_PREFIXES)


def analyze(word, roots):
    """Kembalikan (akar, label) jika word = imbuhan + akar yang dikenal, selain itu None."""
    for pre, label, restores in [('', '', [''])] + PREFIXES:
        if not word.startswith(pre):
            continue
        for suf in SUFFIXES + ['']:
            if not pre and not suf:
                continue
            if suf and not word.endswith(suf):
                continue
            core = word[len(pre):len(word) - len(suf)] if suf else word[len(pre):]
            for r in restores:
                root = r + core
                if len(root) >= MIN_ROOT and root != word and root in roots:
                    return root, affix_label(label, suf)
    return None


def load_freq(path=FREQ_FILE):
    out = []
    for line in Path(path).read_text(encoding='utf-8').splitlines():
        parts = line.split()
        if len(parts) == 2 and WORD_RE.match(parts[0]):
            out.append((parts[0], int(parts[1])))
    return out


def load_blocklist(path=TOOLS / 'blocklist.txt'):
    if not path.exists():
        return set()
    lines = path.read_text(encoding='utf-8').splitlines()
    return {l.strip() for l in lines if l.strip() and not l.startswith('#')}


def select_candidates(freq, blocklist):
    """freq sudah urut dari frekuensi tertinggi."""
    roots = {w for w, c in freq if len(w) >= MIN_ROOT and c >= ROOT_MIN_COUNT}
    modes = {'mudah': [], 'sulit': [], 'imbuhan': []}
    for word, count in freq:
        if word in blocklist or has_particle(word, roots):
            continue
        n = len(word)
        if n == 5:
            modes['mudah'].append((word, count, '', ''))
        elif 7 <= n <= 9:
            res = analyze(word, roots)
            if res:
                modes['imbuhan'].append((word, count, res[0], res[1]))
            elif n <= 8:
                modes['sulit'].append((word, count, '', ''))
    return {m: rows[:CANDIDATE_LIMIT] for m, rows in modes.items()}


def write_review_csv(rows, path):
    with open(path, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['kata', 'frekuensi', 'akar', 'imbuhan', 'setuju'])
        for row in rows:
            w.writerow([*row, ''])


def read_review_csv(path, auto_approve=False):
    with open(path, newline='', encoding='utf-8') as f:
        rows = list(csv.DictReader(f))
    return [r for r in rows if auto_approve or r['setuju'].strip().lower() in APPROVE_VALUES]


def build_outputs(freq, blocklist, tema, approved):
    out = {}
    for mode, rows in approved.items():
        lo, hi = MODE_LENGTHS[mode]
        for r in rows:
            if not (lo <= len(r['kata']) <= hi) or not WORD_RE.match(r['kata']):
                raise ValueError(f"{mode}: '{r['kata']}' tidak memenuhi panjang {lo}-{hi} huruf a-z")
        ordered = sorted(rows, key=lambda r: r['kata'])
        random.Random(f'{SHUFFLE_SEED}-{mode}').shuffle(ordered)
        if mode == 'imbuhan':
            out[f'answers-{mode}.json'] = [
                {'w': encode(r['kata']), 'r': encode(r['akar']), 'a': r['imbuhan']} for r in ordered
            ]
        else:
            out[f'answers-{mode}.json'] = [encode(r['kata']) for r in ordered]

    valid = {n: set() for n in range(5, 10)}
    for w, _ in freq:
        if 5 <= len(w) <= 9 and w not in blocklist:
            valid[len(w)].add(w)
    for rows in approved.values():
        for r in rows:
            valid[len(r['kata'])].add(r['kata'])
    for words in tema.values():
        for w in words:
            valid[len(w)].add(w)
    for n, words in valid.items():
        out[f'valid-{n}.json'] = sorted(words)
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('command', choices=['candidates', 'build'])
    parser.add_argument('--auto-approve', action='store_true', help='setujui semua kandidat (development saja)')
    args = parser.parse_args()

    freq = load_freq()
    blocklist = load_blocklist()

    if args.command == 'candidates':
        for mode, rows in select_candidates(freq, blocklist).items():
            path = TOOLS / f'review-{mode}.csv'
            write_review_csv(rows, path)
            print(f'{path.name}: {len(rows)} kandidat')
        return

    tema = json.loads((DATA / 'tema.json').read_text(encoding='utf-8'))
    approved = {m: read_review_csv(TOOLS / f'review-{m}.csv', args.auto_approve) for m in MODE_LENGTHS}
    if args.auto_approve:
        print('PERINGATAN: --auto-approve aktif. Jangan deploy hasil ini.')
    for name, data in build_outputs(freq, blocklist, tema, approved).items():
        (DATA / name).write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        print(f'data/{name}: {len(data)} entri')


if __name__ == '__main__':
    main()
```

- [ ] **Step 4: Jalankan tes, pastikan lulus**

Run: `python3 -m unittest discover -s tools -v`
Expected: PASS, 12 tes lulus

- [ ] **Step 5: Tambah blocklist, data tema, dan lisensi data**

```text file=tools/blocklist.txt
# Satu kata per baris. Baris diawali # diabaikan.
# Kata di sini dibuang dari jawaban DAN dari daftar tebakan valid.
# Kata kasar
bangsat
bajingan
keparat
brengsek
bedebah
jancok
kampret
sialan
# Kata bahasa Inggris yang sering muncul di korpus subtitle
hello
sorry
thank
thanks
yeah
okay
please
right
money
party
music
water
house
sweet
honey
crazy
happy
never
maybe
fucking
# Nama diri asing yang sering muncul di subtitle
david
james
peter
frank
harry
henry
sarah
emily
jason
kevin
steve
chris
brian
scott
robert
richard
thomas
daniel
michael
charlie
george
jessica
jennifer
amanda
```

```json file=data/tema.json
{
  "kuliner": ["bakso", "rendang", "gudeg", "pempek", "rawon", "lontong", "ketupat", "gulai", "tempe", "sambal", "kerupuk", "martabak", "siomay", "batagor", "cireng", "seblak", "lumpia", "pecel", "ketoprak", "bakwan", "risoles", "serabi", "klepon", "dodol", "wajik", "bubur", "kolak", "cendol", "dawet", "wedang", "bandrek", "sekoteng", "papeda", "tekwan", "bakmi", "kwetiau", "capcay", "rujak", "asinan", "karedok", "lotek", "pepes", "botok", "tongseng", "sayur", "lodeh", "brongkos", "mangut", "bebek", "empal", "dendeng", "getuk", "lemper", "nagasari", "cucur", "lapis", "peyek", "keripik", "tiwul", "oseng", "tumis", "semur", "konro", "pindang"],
  "daerah": ["medan", "padang", "jambi", "bengkulu", "lampung", "banten", "jakarta", "bandung", "bogor", "cirebon", "semarang", "sleman", "malang", "surabaya", "madura", "lombok", "kupang", "flores", "sumba", "timor", "sambas", "ambon", "ternate", "tidore", "manado", "kendari", "makassar", "maros", "toraja", "papua", "jayapura", "sorong", "merauke", "sumatra", "sulawesi", "maluku", "batam", "bintan", "bangka", "belitung", "garut", "tegal", "kudus", "jepara", "blitar", "kediri", "jember", "sumedang", "cianjur", "ciamis", "depok", "bekasi", "serang", "karawang", "klaten", "magelang", "banjar", "kutai", "tarakan", "sumbawa", "sabang", "binjai", "solok", "dumai"],
  "it": ["server", "router", "program", "piranti", "jaringan", "internet", "sandi", "kunci", "enkripsi", "dekripsi", "variabel", "fungsi", "kelas", "objek", "larik", "indeks", "tabel", "kueri", "sintaks", "kompiler", "debug", "galat", "pustaka", "unduh", "unggah", "tautan", "laman", "situs", "peramban", "surel", "berkas", "folder", "memori", "prosesor", "cakram", "monitor", "tetikus", "piksel", "grafis", "layar", "aplikasi", "sistem", "logika", "biner", "modem", "kabel", "nirkabel", "virus", "peretas", "daring", "luring", "pengguna", "skrip", "token", "protokol", "alamat", "domain", "peladen", "klien", "konsol", "terminal", "perintah", "gawai"]
}
```

```text file=data/LICENSE-DATA
Daftar kata di folder data/ (kecuali tema.json) diturunkan dari
FrequencyWords oleh Hermit Dave — https://github.com/hermitdave/FrequencyWords
(content/2018/id/id_50k.txt), berlisensi Creative Commons
Attribution-ShareAlike 4.0 International (CC BY-SA 4.0).

Perubahan: disaring (huruf a-z, panjang 5-9), dibuang kata kasar/asing,
dikurasi manual, diacak, dan jawaban di-encode (XOR + base64).

Seluruh file di folder data/ dirilis ulang di bawah CC BY-SA 4.0:
https://creativecommons.org/licenses/by-sa/4.0/
```

- [ ] **Step 6: Unduh korpus dan buat CSV review**

```bash
curl -L -o tools/id_50k.txt https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/id/id_50k.txt
python3 tools/build_wordlist.py candidates
```

Expected: tiga baris, yaitu `review-mudah.csv: 2500 kandidat`, `review-sulit.csv: N kandidat`, dan `review-imbuhan.csv: N kandidat`, dengan N > 0.

- [ ] **Step 7: Commit**

```bash
git add tools/build_wordlist.py tools/test_build_wordlist.py tools/blocklist.txt tools/review-*.csv data/tema.json data/LICENSE-DATA
git commit -m "feat: add word list pipeline, theme lists and data license"
```

---

### Task 7: Build data dan validasi data

**Files:**
- Create (hasil build): `data/answers-mudah.json`, `data/answers-sulit.json`, `data/answers-imbuhan.json`, `data/valid-5.json` … `data/valid-9.json`
- Test: `tests/data.test.js`

**Interfaces:**
- Consumes: `decodeAnswers` dari `words.js`, dan file-file hasil Task 6
- Produces: file `data/*.json` yang dibaca `words.js` saat runtime

- [ ] **Step 1: Tulis tes validasi data**

```js file=tests/data.test.js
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
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**

Run: `npm test`
Expected: FAIL dengan `ENOENT: no such file or directory, open '.../data/valid-5.json'`

- [ ] **Step 3: Build data untuk development**

```bash
python3 tools/build_wordlist.py build --auto-approve
```

Expected: baris `PERINGATAN: --auto-approve aktif`, lalu jumlah entri untuk 3 file `answers-*` dan 5 file `valid-*`.

- [ ] **Step 4: Jalankan tes, pastikan lulus**

Run: `npm test`
Expected: PASS, seluruh tes JS lulus

- [ ] **Step 5: Commit**

Data hasil `--auto-approve` boleh di-commit selama development. Data ini wajib diganti dengan hasil review sebelum rilis (Task 9).

```bash
git add tests/data.test.js data/answers-*.json data/valid-*.json
git commit -m "feat: add generated word data (dev, unreviewed) and data validation tests"
```

---

### Task 8: Antarmuka (HTML, CSS, UI, wiring)

**Files:**
- Create: `index.html`, `css/style.css`, `js/ui.js`, `js/main.js`

**Interfaces:**
- Consumes: semua ekspor dari Task 1–5
- Produces:
  - `ui.js` mengekspor `STATUS_LABEL`, `renderBoard({length, maxGuesses, guesses, evaluations, current, revealRow})`, `renderKeyboard(states, onKey)`, `toast(msg)`, `shakeRow(i)`, `announce(msg)`, `showError(msg)`, `hideError()`, `renderStats(stats, streak)`, `renderStatsNote(text)`, `renderResult(result|null)`
  - `main.js` adalah entry point dan tidak punya ekspor

- [ ] **Step 1: Markup**

```html file=index.html
<!doctype html>
<html lang="id" data-theme="system">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Kata Harian — Wordle Bahasa Indonesia</title>
  <meta name="description" content="Tebak kata Bahasa Indonesia setiap hari. Mode Mudah, Sulit, Imbuhan, dan Tema.">
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='16' fill='%23538d4e'/><text x='50' y='72' font-size='64' text-anchor='middle' fill='white' font-family='sans-serif' font-weight='700'>K</text></svg>">
  <link rel="stylesheet" href="css/style.css">
  <script type="module" src="js/main.js"></script>
</head>
<body>
  <header class="topbar">
    <button class="icon-btn" id="btn-help" type="button" aria-label="Cara main">?</button>
    <h1>Kata Harian</h1>
    <div class="topbar-right">
      <button class="icon-btn" id="btn-stats" type="button" aria-label="Statistik">📊</button>
      <button class="icon-btn" id="btn-settings" type="button" aria-label="Pengaturan">⚙️</button>
    </div>
  </header>

  <nav class="modes" aria-label="Pilih mode">
    <button type="button" data-mode="mudah" aria-pressed="false">Mudah</button>
    <button type="button" data-mode="sulit" aria-pressed="false">Sulit</button>
    <button type="button" data-mode="imbuhan" aria-pressed="false">Imbuhan</button>
    <button type="button" data-mode="tema" aria-pressed="false">Tema</button>
  </nav>

  <div class="subbar">
    <span id="puzzle-label"></span>
    <select id="tema-select" aria-label="Kategori tema" hidden></select>
    <button id="btn-new-day" type="button" hidden>Kata baru tersedia</button>
  </div>
  <p id="storage-note" class="note" hidden>Statistik tidak tersimpan di perangkat ini.</p>

  <main>
    <div id="board" class="board" aria-label="Papan tebakan"></div>
    <div id="error-box" class="error-box" hidden>
      <p id="error-text"></p>
      <button id="btn-retry" type="button">Muat ulang</button>
    </div>
  </main>

  <div id="keyboard" class="keyboard" aria-label="Keyboard"></div>
  <div id="toast" class="toast" role="status" aria-live="polite"></div>
  <div id="announcer" class="sr-only" aria-live="polite"></div>

  <dialog id="dlg-help">
    <h2>Cara main</h2>
    <p>Tebak kata dalam 6 kesempatan. Setiap tebakan harus kata yang ada di daftar. Tekan Enter untuk mengirim.</p>
    <div class="help-examples">
      <p><span class="tile correct">R</span> Hijau: huruf dan posisinya benar.</p>
      <p><span class="tile present">U</span> Kuning: huruf ada, tetapi di posisi lain.</p>
      <p><span class="tile absent">M</span> Abu-abu: huruf tidak ada di jawaban.</p>
    </div>
    <ul>
      <li><b>Mudah</b>: kata 5 huruf.</li>
      <li><b>Sulit</b>: kata dasar 7–8 huruf.</li>
      <li><b>Imbuhan</b>: kata berimbuhan 7–9 huruf, misalnya <i>berjalan</i>.</li>
      <li><b>Tema</b>: latihan bebas per kategori, tanpa statistik.</li>
    </ul>
    <p>Kata harian berganti setiap pukul 00.00 WIB.</p>
    <form method="dialog"><button>Mengerti</button></form>
  </dialog>

  <dialog id="dlg-stats">
    <h2>Statistik</h2>
    <div id="result-body"></div>
    <div id="stats-body"></div>
    <div class="share-row" id="share-row" hidden>
      <button id="btn-share-text" type="button">Bagikan teks</button>
      <button id="btn-share-image" type="button">Bagikan gambar</button>
      <button id="btn-next-tema" type="button" hidden>Kata lain</button>
    </div>
    <textarea id="share-fallback" readonly hidden aria-label="Teks untuk disalin"></textarea>
    <form method="dialog"><button>Tutup</button></form>
  </dialog>

  <dialog id="dlg-settings">
    <h2>Pengaturan</h2>
    <label>Tampilan
      <select id="set-theme">
        <option value="system">Ikuti sistem</option>
        <option value="light">Terang</option>
        <option value="dark">Gelap</option>
      </select>
    </label>
    <label><input type="checkbox" id="set-contrast"> Kontras tinggi (ramah buta warna)</label>
    <form method="dialog"><button>Tutup</button></form>
  </dialog>

  <canvas id="share-canvas" hidden></canvas>
</body>
</html>
```

- [ ] **Step 2: Gaya**

```css file=css/style.css
:root {
  --bg: #ffffff; --fg: #1a1a1b; --muted: #787c7e; --border: #d3d6da;
  --key: #d3d6da; --key-fg: #1a1a1b;
  --correct: #538d4e; --present: #b59f3b; --absent: #787c7e;
  --gap: 6px; --tile-max: 58px;
  color-scheme: light;
}
[data-theme="dark"] {
  --bg: #121213; --fg: #ffffff; --muted: #818384; --border: #3a3a3c;
  --key: #818384; --key-fg: #ffffff; --absent: #3a3a3c;
  color-scheme: dark;
}
@media (prefers-color-scheme: dark) {
  [data-theme="system"] {
    --bg: #121213; --fg: #ffffff; --muted: #818384; --border: #3a3a3c;
    --key: #818384; --key-fg: #ffffff; --absent: #3a3a3c;
    color-scheme: dark;
  }
}
.high-contrast { --correct: #f5793a; --present: #85c0f9; }

* { box-sizing: border-box; }
body {
  margin: 0; min-height: 100dvh; display: flex; flex-direction: column; align-items: center;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  background: var(--bg); color: var(--fg);
}
button, select, input, textarea { font: inherit; }

.topbar {
  width: 100%; max-width: 520px; display: flex; align-items: center; justify-content: space-between;
  padding: 8px 12px; border-bottom: 1px solid var(--border);
}
.topbar h1 { margin: 0; font-size: 1.5rem; letter-spacing: .05em; }
.icon-btn {
  width: 40px; height: 40px; border: 0; border-radius: 8px; background: none;
  color: var(--fg); font-size: 1.2rem; cursor: pointer;
}

.modes { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; padding: 10px 12px 4px; }
.modes button {
  padding: 6px 14px; border: 1px solid var(--border); border-radius: 999px;
  background: none; color: var(--fg); cursor: pointer;
}
.modes button[aria-pressed="true"] { background: var(--correct); border-color: var(--correct); color: #fff; }

.subbar { display: flex; gap: 8px; align-items: center; min-height: 36px; color: var(--muted); font-size: .9rem; }
.note { margin: 0; color: var(--muted); font-size: .8rem; }

main { flex: 1; width: 100%; display: flex; align-items: center; justify-content: center; padding: 8px 0; }

.board {
  --cols: 5;
  --tile: min(var(--tile-max), calc((100vw - 24px - (var(--cols) - 1) * var(--gap)) / var(--cols)));
  display: grid; gap: var(--gap);
}
.row { display: grid; grid-template-columns: repeat(var(--cols), var(--tile)); gap: var(--gap); }
.tile {
  width: var(--tile); height: var(--tile);
  display: flex; align-items: center; justify-content: center;
  border: 2px solid var(--border); font-weight: 700; font-size: calc(var(--tile) * .5);
  text-transform: uppercase; user-select: none;
}
.tile.filled { border-color: var(--muted); }
.tile.correct, .key.correct { background: var(--correct); border-color: var(--correct); color: #fff; }
.tile.present, .key.present { background: var(--present); border-color: var(--present); color: #fff; }
.tile.absent, .key.absent { background: var(--absent); border-color: var(--absent); color: #fff; }
.tile.reveal { animation: flip .35s ease both; }
.row.shake { animation: shake .4s; }
@keyframes flip { from { transform: rotateX(90deg); } to { transform: rotateX(0); } }
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  20%, 60% { transform: translateX(-6px); }
  40%, 80% { transform: translateX(6px); }
}

.keyboard { width: 100%; max-width: 520px; padding: 0 6px 10px; }
.kb-row { display: flex; gap: 5px; justify-content: center; margin-bottom: 6px; }
.key {
  flex: 1; max-width: 44px; height: 56px; padding: 0; border: 0; border-radius: 6px;
  background: var(--key); color: var(--key-fg); font-weight: 600; text-transform: uppercase; cursor: pointer;
}
.key.wide { flex: 1.5; max-width: 68px; font-size: .75rem; }

.toast {
  position: fixed; top: 90px; left: 50%; transform: translateX(-50%); z-index: 10;
  padding: 10px 16px; border-radius: 6px; background: var(--fg); color: var(--bg); font-weight: 600;
  opacity: 0; pointer-events: none; transition: opacity .2s;
}
.toast.show { opacity: 1; }
.sr-only {
  position: absolute; width: 1px; height: 1px; overflow: hidden;
  clip: rect(0 0 0 0); white-space: nowrap;
}

dialog {
  width: min(420px, calc(100vw - 32px)); padding: 20px; border: 0; border-radius: 12px;
  background: var(--bg); color: var(--fg); box-shadow: 0 10px 40px rgba(0, 0, 0, .3);
}
dialog::backdrop { background: rgba(0, 0, 0, .5); }
dialog h2 { margin-top: 0; }
dialog label { display: block; margin: 12px 0; }
dialog button, .error-box button, #btn-new-day {
  padding: 8px 14px; border: 0; border-radius: 8px; background: var(--correct); color: #fff; cursor: pointer;
}
.help-examples .tile { display: inline-flex; width: 36px; height: 36px; font-size: 1rem; margin-right: 8px; }

.stat-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; text-align: center; }
.stat-grid b { display: block; font-size: 1.6rem; }
.stat-grid span { color: var(--muted); font-size: .75rem; }
.dist { list-style: none; margin: 0; padding: 0; }
.dist li { display: flex; gap: 6px; align-items: center; margin: 4px 0; }
.dist i { padding: 2px 6px; background: var(--absent); color: #fff; font-style: normal; text-align: right; }
.result { font-size: 1.1rem; font-weight: 700; }
.breakdown { font-family: ui-monospace, monospace; }
.share-row { display: flex; gap: 8px; flex-wrap: wrap; margin: 12px 0; }
#share-fallback { width: 100%; min-height: 140px; margin-bottom: 12px; }
.error-box { text-align: center; }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; }
}
```

- [ ] **Step 3: Modul UI**

```js file=js/ui.js
export const STATUS_LABEL = { correct: 'benar', present: 'ada, posisi salah', absent: 'tidak ada' };

const $ = (id) => document.getElementById(id);

export function renderBoard({ length, maxGuesses, guesses, evaluations, current, revealRow = -1 }) {
  const board = $('board');
  board.style.setProperty('--cols', length);
  board.replaceChildren();
  for (let r = 0; r < maxGuesses; r++) {
    const row = document.createElement('div');
    row.className = 'row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', `Tebakan ${r + 1}`);
    const word = r < guesses.length ? guesses[r] : r === guesses.length ? current : '';
    for (let c = 0; c < length; c++) {
      const tile = document.createElement('div');
      const ch = word[c] ?? '';
      tile.className = 'tile';
      tile.textContent = ch;
      if (ch) tile.classList.add('filled');
      const s = evaluations[r]?.[c];
      if (s) {
        tile.classList.add(s);
        tile.setAttribute('aria-label', `${ch.toUpperCase()}, ${STATUS_LABEL[s]}`);
        if (r === revealRow) {
          tile.classList.add('reveal');
          tile.style.animationDelay = `${c * 80}ms`;
        }
      }
      row.append(tile);
    }
    board.append(row);
  }
}

const KEY_ROWS = [
  [...'qwertyuiop'],
  [...'asdfghjkl'],
  ['enter', ...'zxcvbnm', 'backspace'],
];

export function renderKeyboard(states, onKey) {
  const kb = $('keyboard');
  kb.replaceChildren();
  for (const keys of KEY_ROWS) {
    const row = document.createElement('div');
    row.className = 'kb-row';
    for (const key of keys) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.key = key;
      if (key === 'enter') {
        btn.textContent = 'Enter';
        btn.className = 'key wide';
      } else if (key === 'backspace') {
        btn.textContent = '⌫';
        btn.className = 'key wide';
        btn.setAttribute('aria-label', 'Hapus');
      } else {
        btn.textContent = key;
        btn.className = `key ${states[key] ?? ''}`.trim();
      }
      row.append(btn);
    }
    kb.append(row);
  }
  kb.onclick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    btn.blur(); // agar Enter dari keyboard fisik tidak memicu tombol ini lagi
    onKey(btn.dataset.key);
  };
}

let toastTimer;
export function toast(msg, ms = 1800) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

export function shakeRow(index) {
  const row = $('board').children[index];
  if (!row) return;
  row.classList.remove('shake');
  void row.offsetWidth; // restart animasi
  row.classList.add('shake');
}

export function announce(msg) {
  $('announcer').textContent = msg;
}

export function showError(msg) {
  $('error-text').textContent = msg;
  $('error-box').hidden = false;
  $('board').hidden = true;
}

export function hideError() {
  $('error-box').hidden = true;
  $('board').hidden = false;
}

export function renderStats(stats, streak) {
  const winPct = stats.played ? Math.round((stats.wins / stats.played) * 100) : 0;
  const max = Math.max(1, ...stats.dist);
  const bars = stats.dist
    .map((n, i) => `<li><span>${i + 1}</span><i style="width:${Math.max(8, (n / max) * 100)}%">${n}</i></li>`)
    .join('');
  $('stats-body').innerHTML = `
    <div class="stat-grid">
      <div><b>${stats.played}</b><span>Dimainkan</span></div>
      <div><b>${winPct}%</b><span>Menang</span></div>
      <div><b>${streak}</b><span>Streak</span></div>
      <div><b>${stats.maxStreak}</b><span>Streak terbaik</span></div>
    </div>
    <h3>Distribusi tebakan</h3>
    <ol class="dist">${bars}</ol>`;
}

export function renderStatsNote(text) {
  const p = document.createElement('p');
  p.className = 'note';
  p.textContent = text;
  $('stats-body').replaceChildren(p);
}

export function renderResult(result) {
  const el = $('result-body');
  el.replaceChildren();
  if (!result) return;
  const p = document.createElement('p');
  p.className = 'result';
  p.textContent = result.won ? 'Hebat! Tebakanmu benar.' : `Jawabannya: ${result.answer.toUpperCase()}`;
  el.append(p);
  if (result.breakdown) {
    const b = document.createElement('p');
    b.className = 'breakdown';
    b.textContent = result.breakdown;
    el.append(b);
  }
}
```

- [ ] **Step 4: Wiring aplikasi**

```js file=js/main.js
import { MODES, MAX_GUESSES, SITE_URL, TEMA_LABELS } from './config.js';
import { createGame, submitGuess, letterStates } from './engine.js';
import { wibDateString, dayNumber, dailyAnswer } from './daily.js';
import {
  createStore, loadStats, saveStats, recordResult, effectiveStreak,
  loadProgress, saveProgress, loadSettings, saveSettings,
} from './stats.js';
import { loadAnswers, loadValidSet, loadTema } from './words.js';
import { shareHeader, scoreLabel, buildShareText, shareText, drawShareImage, shareImage } from './share.js';
import * as ui from './ui.js';

const $ = (id) => document.getElementById(id);

function safeLocalStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

const store = createStore(safeLocalStorage());
const ERRORS = { 'too-short': 'Hurufnya kurang', 'not-in-list': 'Tidak ada di daftar kata' };

const app = {
  mode: 'mudah',
  day: null,
  dateStr: null,
  entry: null,
  valid: null,
  game: null,
  current: '',
  revealRow: -1,
  busy: false,
  settings: loadSettings(store),
  tema: null,
  temaCategory: 'kuliner',
};

const isDaily = () => MODES[app.mode].daily;

function applySettings() {
  document.documentElement.dataset.theme = app.settings.theme;
  document.body.classList.toggle('high-contrast', app.settings.highContrast);
  $('set-theme').value = app.settings.theme;
  $('set-contrast').checked = app.settings.highContrast;
}

function render() {
  const g = app.game;
  ui.renderBoard({
    length: g.answer.length, maxGuesses: g.maxGuesses, guesses: g.guesses,
    evaluations: g.evaluations, current: app.current, revealRow: app.revealRow,
  });
  ui.renderKeyboard(letterStates(g), onKey);
  app.revealRow = -1;
}

async function startDaily(mode) {
  app.dateStr = wibDateString();
  app.day = dayNumber(app.dateStr);
  const answers = await loadAnswers(mode);
  app.entry = dailyAnswer(answers, app.day);
  app.valid = await loadValidSet(app.entry.word.length);
  const saved = loadProgress(store, mode, app.day);
  app.game = saved && saved.answer === app.entry.word
    ? saved
    : createGame({ answer: app.entry.word, maxGuesses: MAX_GUESSES });
  $('puzzle-label').textContent = `#${app.day} · ${MODES[mode].label} · ${app.entry.word.length} huruf`;
}

async function startTema() {
  app.tema ??= await loadTema();
  const sel = $('tema-select');
  if (!sel.options.length) {
    for (const key of Object.keys(app.tema)) sel.add(new Option(TEMA_LABELS[key] ?? key, key));
    sel.value = app.temaCategory;
  }
  const words = app.tema[app.temaCategory];
  const word = words[Math.floor(Math.random() * words.length)];
  app.entry = { word };
  app.day = null;
  app.dateStr = null;
  app.valid = await loadValidSet(word.length);
  app.game = createGame({ answer: word, maxGuesses: MAX_GUESSES });
  $('puzzle-label').textContent = `Latihan · ${TEMA_LABELS[app.temaCategory]} · ${word.length} huruf`;
}

async function startMode(mode) {
  app.mode = mode;
  app.current = '';
  app.busy = true;
  document.querySelectorAll('.modes button').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  });
  $('tema-select').hidden = mode !== 'tema';
  $('btn-new-day').hidden = true;
  ui.hideError();
  try {
    if (MODES[mode].daily) await startDaily(mode);
    else await startTema();
    render();
    if (app.game.status !== 'playing') openStats();
  } catch (err) {
    console.error(err);
    ui.showError('Daftar kata gagal dimuat. Periksa koneksi lalu coba lagi.');
  } finally {
    app.busy = false;
  }
}

function onKey(key) {
  if (app.busy || !app.game || app.game.status !== 'playing') return;
  if (key === 'enter') {
    submit();
    return;
  }
  if (key === 'backspace') app.current = app.current.slice(0, -1);
  else if (/^[a-z]$/.test(key) && app.current.length < app.game.answer.length) app.current += key;
  else return;
  render();
}

function submit() {
  const rowIndex = app.game.guesses.length;
  const { state, error } = submitGuess(app.game, app.current, (w) => app.valid.has(w));
  if (error) {
    ui.toast(ERRORS[error] ?? 'Permainan sudah selesai');
    ui.shakeRow(rowIndex);
    return;
  }
  app.game = state;
  app.current = '';
  app.revealRow = rowIndex;
  const guess = state.guesses.at(-1);
  const ev = state.evaluations.at(-1);
  ui.announce(`Tebakan ${rowIndex + 1}: ${[...guess].map((ch, i) => `${ch.toUpperCase()} ${ui.STATUS_LABEL[ev[i]]}`).join(', ')}`);
  if (isDaily()) saveProgress(store, app.mode, app.day, state);
  render();

  if (state.status !== 'playing') {
    if (isDaily()) {
      const stats = recordResult(loadStats(store, app.mode), {
        day: app.day, won: state.status === 'won', guessCount: state.guesses.length,
      });
      saveStats(store, app.mode, stats);
    }
    setTimeout(openStats, 900);
  }
}

function breakdownText() {
  const { word, root, affix } = app.entry;
  if (!root) return null;
  let parts;
  if (affix.includes('…')) parts = affix.split('…');
  else if (affix.endsWith('-')) parts = [affix, ''];
  else parts = ['', affix];
  return `${word} = ${[parts[0], root, parts[1]].filter(Boolean).join(' + ')}`;
}

function openStats() {
  if (isDaily()) {
    const s = loadStats(store, app.mode);
    ui.renderStats(s, effectiveStreak(s, dayNumber(wibDateString())));
  } else {
    ui.renderStatsNote('Mode latihan tidak menyimpan statistik.');
  }
  const finished = !!app.game && app.game.status !== 'playing';
  ui.renderResult(finished
    ? { won: app.game.status === 'won', answer: app.game.answer, breakdown: breakdownText() }
    : null);
  $('share-row').hidden = !finished;
  $('btn-next-tema').hidden = !(finished && !isDaily());
  $('share-fallback').hidden = true;
  if (!$('dlg-stats').open) $('dlg-stats').showModal();
}

function shareInfo() {
  return {
    header: shareHeader({
      daily: isDaily(), dayNumber: app.day, modeLabel: MODES[app.mode].label,
      categoryLabel: TEMA_LABELS[app.temaCategory],
    }),
    score: scoreLabel({
      won: app.game.status === 'won', guessCount: app.game.guesses.length, maxGuesses: app.game.maxGuesses,
    }),
    evaluations: app.game.evaluations,
    highContrast: app.settings.highContrast,
  };
}

function updateSettings(patch) {
  app.settings = { ...app.settings, ...patch };
  saveSettings(store, app.settings);
  applySettings();
}

function wireEvents() {
  document.querySelectorAll('.modes button').forEach((b) => {
    b.addEventListener('click', () => {
      b.blur();
      if (b.dataset.mode !== app.mode || !app.game) startMode(b.dataset.mode);
    });
  });

  $('btn-help').addEventListener('click', () => $('dlg-help').showModal());
  $('btn-stats').addEventListener('click', openStats);
  $('btn-settings').addEventListener('click', () => $('dlg-settings').showModal());
  $('btn-retry').addEventListener('click', () => startMode(app.mode));
  $('btn-new-day').addEventListener('click', () => startMode(app.mode));

  $('tema-select').addEventListener('change', (e) => {
    app.temaCategory = e.target.value;
    startMode('tema');
  });
  $('btn-next-tema').addEventListener('click', () => {
    $('dlg-stats').close();
    startMode('tema');
  });

  $('set-theme').addEventListener('change', (e) => updateSettings({ theme: e.target.value }));
  $('set-contrast').addEventListener('change', (e) => updateSettings({ highContrast: e.target.checked }));

  $('btn-share-text').addEventListener('click', async () => {
    const text = buildShareText({ ...shareInfo(), url: SITE_URL });
    const result = await shareText(text);
    if (result === 'copied') ui.toast('Disalin ke clipboard');
    if (result === 'manual') {
      const ta = $('share-fallback');
      ta.value = text;
      ta.hidden = false;
      ta.select();
    }
  });

  $('btn-share-image').addEventListener('click', async () => {
    const canvas = $('share-canvas');
    drawShareImage(canvas, { ...shareInfo(), dateLabel: app.dateStr ?? wibDateString() });
    const name = isDaily()
      ? `kata-harian-${app.mode}-${app.day}.png`
      : `kata-harian-tema-${app.temaCategory}.png`;
    const result = await shareImage(canvas, name);
    if (result === 'downloaded') ui.toast('Gambar diunduh');
  });

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.target.closest?.('select, input, textarea')) return;
    const key = e.key.toLowerCase();
    if (key === 'enter' && e.target.closest?.('button')) return; // biarkan tombol yang fokus bekerja
    if (key === 'enter' || key === 'backspace' || /^[a-z]$/.test(key)) {
      e.preventDefault();
      onKey(key);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && isDaily() && app.dateStr && wibDateString() !== app.dateStr) {
      $('btn-new-day').hidden = false;
    }
  });
}

applySettings();
$('storage-note').hidden = store.available;
wireEvents();
startMode('mudah');
```

- [ ] **Step 5: Jalankan tes otomatis (regresi)**

Run: `npm test`
Expected: PASS, seluruh tes lulus

- [ ] **Step 6: Verifikasi manual di browser**

Jalankan server lokal. Modul ES dan `fetch` tidak bekerja dari `file://`.

```bash
python3 -m http.server 8000
```

Buka `http://localhost:8000`, lalu cek setiap poin:
1. Mode Mudah tampil dengan 5 kolom dan label `#n · Mudah · 5 huruf`.
2. Ketik `zzzzz` lalu Enter: muncul toast "Tidak ada di daftar kata" dan baris bergetar. Ketik 3 huruf lalu Enter: muncul "Hurufnya kurang".
3. Lihat jawaban hari ini di console DevTools: `(await import('./js/words.js')).loadAnswers('mudah')`, ambil indeks `#n`. Tebak dengan benar: ubin beranimasi, lalu dialog statistik muncul dengan Dimainkan 1 dan Streak 1.
4. Refresh halaman: papan tetap terisi, dialog hasil muncul lagi, dan statistik tidak bertambah.
5. Klik "Bagikan teks" di desktop: muncul toast "Disalin". Isi clipboard harus sesuai format di spec.
6. Klik "Bagikan gambar": PNG terunduh, dan gambarnya tidak memuat huruf.
7. Mode Imbuhan: setelah selesai, baris uraian tampil (misalnya `berjalan = ber- + jalan`).
8. Mode Tema: muncul pilihan kategori. Setelah selesai, dialog menampilkan "Mode latihan tidak menyimpan statistik" dan tombol "Kata lain".
9. Pengaturan: pilihan Gelap/Terang langsung berubah. Kontras tinggi mengubah hijau/kuning menjadi oranye/biru.
10. DevTools → emulasi lebar 360px, mode Imbuhan dengan kata 9 huruf: papan tidak meluap ke samping.
11. DevTools → Application → blokir storage, atau buka di jendela privat Safari: muncul catatan "Statistik tidak tersimpan", dan game tetap bisa dimainkan.

- [ ] **Step 7: Commit**

```bash
git add index.html css/style.css js/ui.js js/main.js
git commit -m "feat: add game UI, keyboard, dialogs and share wiring"
```

---

### Task 9: Review data, dokumentasi, dan deploy

**Files:**
- Create: `README.md`, `LICENSE`
- Modify: `tools/review-*.csv` (diisi manual), `data/answers-*.json` dan `data/valid-*.json` (build ulang), `js/config.js` (`EPOCH_DATE`, bila tanggal rilis berbeda)

**Interfaces:**
- Consumes: pipeline dari Task 6, tes data dari Task 7

- [ ] **Step 1: Review CSV secara manual (dilakukan pemilik proyek)**

Buka `tools/review-mudah.csv`, `review-sulit.csv`, dan `review-imbuhan.csv` di aplikasi spreadsheet. Isi kolom `setuju` dengan `y` untuk kata yang memenuhi semua syarat berikut:
- Umum dan dikenal luas.
- Bukan nama diri, slang, kata asing, atau kata kasar.
- Untuk Imbuhan: akar dan label imbuhannya benar. Perbaiki kolom `akar` atau `imbuhan` jika keliru.
- Untuk Sulit: berupa kata dasar, bukan kata berimbuhan yang lolos dari heuristik.

Targetnya sekitar 1.500 kata per mode. Tes hanya mengecek batas minimum 300.

- [ ] **Step 2: Build ulang dari hasil review dan jalankan tes**

```bash
python3 tools/build_wordlist.py build
npm test
python3 -m unittest discover -s tools
```

Expected: tidak ada baris `PERINGATAN`, dan semua tes lulus.

- [ ] **Step 3: Tetapkan tanggal rilis**

Jika rilis publik tidak jatuh pada 2026-12-15, ubah `EPOCH_DATE` di `js/config.js` ke tanggal rilis (format `YYYY-MM-DD`, WIB) **sebelum** push pertama. Setelah push pertama, nilai ini tidak boleh diubah lagi.

- [ ] **Step 4: README dan lisensi kode**

~~~~markdown file=README.md
# Kata Harian — Wordle Bahasa Indonesia

Game tebak kata Bahasa Indonesia, statis tanpa backend. Main di: https://ichigosky21.github.io/wordle/

## Mode
- **Mudah**: kata 5 huruf (harian)
- **Sulit**: kata dasar 7–8 huruf (harian)
- **Imbuhan**: kata berimbuhan 7–9 huruf, dengan uraian akar dan imbuhan setelah selesai (harian)
- **Tema**: latihan bebas per kategori (Kuliner, Daerah, Istilah IT)

Kata harian berganti pukul 00.00 WIB dan sama untuk semua pemain. Statistik disimpan di `localStorage` browser masing-masing.

## Catatan kejujuran
Jawaban di-encode ringan (XOR + base64) supaya tidak terbaca sekilas. Ini **bukan** pengaman anti-curang: siapa pun bisa melihat jawaban lewat DevTools.

## Pengembangan
Tidak ada dependensi dan tidak ada build step.

```bash
python3 -m http.server 8000           # buka http://localhost:8000
npm test                              # tes JS (Node 22+)
python3 -m unittest discover -s tools # tes pipeline data
```

### Membangun ulang daftar kata
```bash
curl -L -o tools/id_50k.txt https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/id/id_50k.txt
python3 tools/build_wordlist.py candidates   # buat tools/review-*.csv
# isi kolom 'setuju' dengan y
python3 tools/build_wordlist.py build
```

## Lisensi
- Kode: MIT (lihat `LICENSE`).
- Data kata: diturunkan dari [FrequencyWords](https://github.com/hermitdave/FrequencyWords) oleh Hermit Dave, CC BY-SA 4.0 (lihat `data/LICENSE-DATA`).
~~~~

```text file=LICENSE
MIT License

Copyright (c) 2026 IchigoSky21

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

- [ ] **Step 5: Commit**

```bash
git add README.md LICENSE tools/review-*.csv data/ js/config.js
git commit -m "chore: reviewed word data, README and license"
```

- [ ] **Step 6: Push dan aktifkan GitHub Pages (butuh konfirmasi pemilik)**

```bash
# Repo IchigoSky21/wordle sudah ada (kosong saat rencana dibuat) dan sudah menjadi remote origin.
git push -u origin main
gh api -X POST repos/IchigoSky21/wordle/pages -f "source[branch]=main" -f "source[path]=/"
```

Expected: dalam 1–2 menit, `https://ichigosky21.github.io/wordle/` sudah menampilkan game. Setelah itu, ulangi poin 1, 5, dan 10 dari checklist manual Task 8 di URL publik dan di HP Android.
