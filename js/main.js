import { MODES, MAX_GUESSES, SITE_URL, TEMA_LABELS } from './config.js';
import { createGame, submitGuess, letterStates, normalizeTyped } from './engine.js';
import {
  wibDateString, dayNumber, dailyAnswer, msUntilNextWibMidnight, formatCountdown, pickRandom,
} from './daily.js';
import {
  createStore, loadStats, saveStats, recordResult, effectiveStreak,
  loadProgress, saveProgress, loadSettings, saveSettings,
} from './stats.js';
import { loadAnswers, loadValidSet, loadTema } from './words.js';
import { shareHeader, scoreLabel, buildShareText, shareText, drawShareImage, shareImage } from './share.js';
import { kbbiUrl, reportIssueUrl } from './links.js';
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
  // 'daily' = kata harian (dicatat), 'practice' = kata acak, 'replay' = ulang kata hari ini.
  session: 'daily',
  day: null,
  dateStr: null,
  answers: null,
  dailyEntry: null,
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

const isDailyMode = () => MODES[app.mode].daily;
const isRecorded = () => isDailyMode() && app.session === 'daily';
const isNative = () => app.settings.keyboard === 'native';

function applySettings() {
  document.documentElement.dataset.theme = app.settings.theme;
  document.body.classList.toggle('high-contrast', app.settings.highContrast);
  const radio = document.querySelector(`input[name="theme"][value="${app.settings.theme}"]`);
  if (radio) radio.checked = true;
  $('set-contrast').checked = app.settings.highContrast;
  document.body.classList.toggle('kb-native', isNative());
  const kb = document.querySelector(`input[name="keyboard"][value="${app.settings.keyboard}"]`);
  if (kb) kb.checked = true;
  $('kb-toggle-text').textContent = isNative() ? 'Pakai keyboard game' : 'Pakai keyboard HP';
  if (app.game) render();
}

function render() {
  const g = app.game;
  ui.renderBoard({
    length: g.answer.length, maxGuesses: g.maxGuesses, guesses: g.guesses,
    evaluations: g.evaluations, current: app.current, revealRow: app.revealRow,
    activeRow: g.status === 'playing' ? g.guesses.length : -1,
  });
  const states = letterStates(g);
  ui.renderKeyboard(states, onKey);
  ui.renderLetterStrip(states);
  const input = $('native-input');
  if (input.value !== app.current) input.value = app.current;
  $('native-hint').hidden = !(isNative() && g.status === 'playing');
  app.revealRow = -1;
}

function setLabel(text) {
  $('puzzle-label').textContent = text;
  $('btn-back-daily').hidden = !(isDailyMode() && app.session !== 'daily');
}

async function startDaily(mode) {
  app.session = 'daily';
  app.dateStr = wibDateString();
  app.day = dayNumber(app.dateStr);
  app.answers = await loadAnswers(mode);
  app.dailyEntry = dailyAnswer(app.answers, app.day);
  app.entry = app.dailyEntry;
  app.valid = await loadValidSet(app.entry.word.length);
  const saved = loadProgress(store, mode, app.day);
  app.game = saved && saved.answer === app.entry.word
    ? saved
    : createGame({ answer: app.entry.word, maxGuesses: MAX_GUESSES });
  setLabel(`#${app.day} · ${MODES[mode].label} · ${app.entry.word.length} huruf`);
}

// Ronde tambahan di mode harian: tidak dicatat di statistik dan tidak menimpa progres harian.
async function startPractice(kind) {
  app.session = kind;
  app.entry = kind === 'replay' ? app.dailyEntry : pickRandom(app.answers, app.dailyEntry.word);
  app.valid = await loadValidSet(app.entry.word.length);
  app.game = createGame({ answer: app.entry.word, maxGuesses: MAX_GUESSES });
  app.current = '';
  const what = kind === 'replay' ? `Ulang #${app.day}` : 'Latihan';
  setLabel(`${what} · ${MODES[app.mode].label} · ${app.entry.word.length} huruf`);
  render();
}

async function startTema() {
  app.session = 'practice';
  app.tema ??= await loadTema();
  const sel = $('tema-select');
  if (!sel.options.length) {
    for (const key of Object.keys(app.tema)) sel.add(new Option(TEMA_LABELS[key] ?? key, key));
    sel.value = app.temaCategory;
  }
  const word = pickRandom(app.tema[app.temaCategory], app.entry?.word);
  app.entry = { word };
  app.day = null;
  app.dateStr = null;
  app.valid = await loadValidSet(word.length);
  app.game = createGame({ answer: word, maxGuesses: MAX_GUESSES });
  setLabel(`Latihan · ${TEMA_LABELS[app.temaCategory]} · ${word.length} huruf`);
}

async function startMode(mode, { showFinished = true } = {}) {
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
    if (showFinished && app.game.status !== 'playing') openStats();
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
  if (isRecorded()) saveProgress(store, app.mode, app.day, state);
  render();

  if (state.status !== 'playing') {
    $('native-input').blur(); // tutup keyboard HP saat permainan selesai
    if (isRecorded()) {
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

let countdownTimer;
function startCountdown() {
  const tick = () => ui.setCountdown(formatCountdown(msUntilNextWibMidnight()));
  tick();
  clearInterval(countdownTimer);
  countdownTimer = setInterval(tick, 1000);
}

function openStats() {
  const finished = !!app.game && app.game.status !== 'playing';
  if (isDailyMode()) {
    const s = loadStats(store, app.mode);
    const highlight = isRecorded() && app.game?.status === 'won' ? app.game.guesses.length : 0;
    ui.renderStats(s, effectiveStreak(s, dayNumber(wibDateString())), highlight);
    $('countdown-box').hidden = false;
    startCountdown();
  } else {
    ui.renderStatsNote('Mode Tema adalah latihan bebas, jadi tidak menyimpan statistik.');
    $('countdown-box').hidden = true;
  }
  ui.renderResult(finished
    ? {
      won: app.game.status === 'won', answer: app.game.answer,
      guessCount: app.game.guesses.length, breakdown: breakdownText(),
    }
    : null);
  $('practice-note').hidden = !(isDailyMode() && app.session !== 'daily');
  $('share-row').hidden = !finished;
  $('replay-row').hidden = !finished;
  $('btn-practice').hidden = !isDailyMode();
  $('btn-replay').hidden = !isDailyMode();
  $('btn-next-tema').hidden = isDailyMode();
  $('share-fallback').hidden = true;
  $('links-row').hidden = !finished;
  updateOnlineState();
  if (finished) {
    $('link-kbbi').href = kbbiUrl(app.game.answer);
    $('link-report').href = reportIssueUrl({
      word: app.game.answer,
      modeLabel: isDailyMode() ? MODES[app.mode].label : `Tema ${TEMA_LABELS[app.temaCategory]}`,
      puzzle: isRecorded() ? `#${app.day}` : app.session === 'replay' ? `Ulang #${app.day}` : 'Latihan',
      breakdown: breakdownText(),
      date: wibDateString(),
    });
  }
  if (!$('dlg-stats').open) $('dlg-stats').showModal();
}

// Tautan KBBI dan laporan butuh internet; saat offline, redupkan dan tampilkan keterangan.
function updateOnlineState() {
  const offline = !navigator.onLine;
  $('links-row').classList.toggle('offline', offline);
  $('links-offline').hidden = !(offline && !$('links-row').hidden);
}

function shareInfo() {
  return {
    header: shareHeader({
      daily: isRecorded(), dayNumber: app.day, modeLabel: MODES[app.mode].label,
      categoryLabel: isDailyMode() ? undefined : TEMA_LABELS[app.temaCategory],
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

function closeStatsThen(fn) {
  $('dlg-stats').close();
  fn();
}

function wireEvents() {
  document.querySelectorAll('.modes button').forEach((b) => {
    b.addEventListener('click', () => {
      b.blur();
      const backToDaily = MODES[b.dataset.mode].daily && app.session !== 'daily';
      if (b.dataset.mode !== app.mode || !app.game) startMode(b.dataset.mode);
      else if (backToDaily) startMode(b.dataset.mode, { showFinished: false });
    });
  });

  $('btn-help').addEventListener('click', () => $('dlg-help').showModal());
  $('btn-stats').addEventListener('click', openStats);
  $('btn-settings').addEventListener('click', () => $('dlg-settings').showModal());
  $('btn-retry').addEventListener('click', () => startMode(app.mode));
  $('btn-new-day').addEventListener('click', () => startMode(app.mode));
  $('btn-back-daily').addEventListener('click', () => startMode(app.mode, { showFinished: false }));
  $('dlg-stats').addEventListener('close', () => clearInterval(countdownTimer));
  for (const id of ['link-kbbi', 'link-report']) {
    $(id).addEventListener('click', (e) => {
      if (!navigator.onLine) e.preventDefault();
    });
  }
  window.addEventListener('online', updateOnlineState);
  window.addEventListener('offline', updateOnlineState);

  $('tema-select').addEventListener('change', (e) => {
    app.temaCategory = e.target.value;
    startMode('tema');
  });
  $('btn-next-tema').addEventListener('click', () => closeStatsThen(() => startMode('tema')));
  $('btn-practice').addEventListener('click', () => closeStatsThen(() => startPractice('practice')));
  $('btn-replay').addEventListener('click', () => closeStatsThen(() => startPractice('replay')));

  document.querySelectorAll('input[name="theme"]').forEach((r) => {
    r.addEventListener('change', () => updateSettings({ theme: r.value }));
  });
  $('set-contrast').addEventListener('change', (e) => updateSettings({ highContrast: e.target.checked }));
  document.querySelectorAll('input[name="keyboard"]').forEach((r) => {
    r.addEventListener('change', () => updateSettings({ keyboard: r.value }));
  });

  // Keyboard HP: input tak terlihat di atas papan. Nilai input selalu disamakan dengan app.current.
  const input = $('native-input');
  input.addEventListener('input', () => {
    if (app.busy || !app.game || app.game.status !== 'playing') {
      input.value = app.current;
      return;
    }
    app.current = normalizeTyped(input.value, app.game.answer.length);
    render();
  });
  $('native-form').addEventListener('submit', (e) => {
    e.preventDefault();
    onKey('enter');
  });
  input.addEventListener('focus', () => {
    setTimeout(() => $('board').scrollIntoView({ block: 'center', behavior: 'smooth' }), 300);
  });
  $('btn-kb-toggle').hidden = !matchMedia('(pointer: coarse)').matches;
  $('btn-kb-toggle').addEventListener('click', () => {
    updateSettings({ keyboard: isNative() ? 'game' : 'native' });
    if (isNative()) input.focus(); // di dalam klik pengguna, jadi keyboard HP ikut terbuka
  });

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
    const name = isRecorded()
      ? `kata-harian-${app.mode}-${app.day}.png`
      : `kata-harian-latihan-${isDailyMode() ? app.mode : app.temaCategory}.png`;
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
    if (document.visibilityState === 'visible' && isDailyMode() && app.dateStr && wibDateString() !== app.dateStr) {
      $('btn-new-day').hidden = false;
    }
  });
}

applySettings();
$('storage-note').hidden = store.available;
wireEvents();
startMode('mudah');

// Offline: service worker menyimpan file game agar tetap bisa dimainkan tanpa internet.
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker gagal didaftarkan', err));
}
