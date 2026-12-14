import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wibDateString, dayNumber, dailyAnswer, msUntilNextWibMidnight, formatCountdown, pickRandom } from '../js/daily.js';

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

test('hitung mundur ke tengah malam WIB berikutnya', () => {
  assert.equal(msUntilNextWibMidnight(new Date('2026-12-14T16:59:59Z')), 1000);
  assert.equal(msUntilNextWibMidnight(new Date('2026-12-14T17:00:00Z')), 86_400_000);
  assert.equal(msUntilNextWibMidnight(new Date('2026-12-14T05:00:00Z')), 12 * 3_600_000);
});

test('formatCountdown menampilkan JJ:MM:DD', () => {
  assert.equal(formatCountdown(3_723_000), '01:02:03');
  assert.equal(formatCountdown(999), '00:00:00');
  assert.equal(formatCountdown(-5), '00:00:00');
});

test('pickRandom melewati kata yang dikecualikan', () => {
  const list = [{ word: 'rumah' }, { word: 'makan' }, { word: 'pergi' }];
  assert.deepEqual(pickRandom(list, 'rumah', () => 0), { word: 'makan' });
  assert.deepEqual(pickRandom(list, 'rumah', () => 0.99), { word: 'pergi' });
  assert.equal(pickRandom(['a', 'b'], 'a', () => 0.5), 'b');
  assert.throws(() => pickRandom([{ word: 'rumah' }], 'rumah'), /kosong/);
});
