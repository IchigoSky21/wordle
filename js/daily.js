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

const WIB_OFFSET_MS = 7 * 3_600_000; // WIB = UTC+7, tanpa DST

export function msUntilNextWibMidnight(now = new Date()) {
  const sinceMidnight = (((now.getTime() + WIB_OFFSET_MS) % DAY_MS) + DAY_MS) % DAY_MS;
  return DAY_MS - sinceMidnight;
}

export function formatCountdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}

// Ambil entri acak (string atau {word}) selain excludeWord. rand bisa diganti untuk tes.
export function pickRandom(list, excludeWord, rand = Math.random) {
  const pool = list.filter((x) => (typeof x === 'string' ? x : x.word) !== excludeWord);
  if (!pool.length) throw new Error('Daftar jawaban kosong');
  return pool[Math.floor(rand() * pool.length)];
}
