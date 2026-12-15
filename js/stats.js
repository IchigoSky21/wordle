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

export const DEFAULT_SETTINGS = { theme: 'system', highContrast: false, keyboard: 'game' };

export function loadSettings(store) {
  const s = store.read(SETTINGS_KEY, null);
  return { ...DEFAULT_SETTINGS, ...(s && typeof s === 'object' ? s : {}) };
}

export function saveSettings(store, settings) {
  return store.write(SETTINGS_KEY, settings);
}
