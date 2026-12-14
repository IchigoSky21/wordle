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
