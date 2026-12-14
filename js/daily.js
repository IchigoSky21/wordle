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
