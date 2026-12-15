// Tanggal rilis publik pertama (WIB). JANGAN diubah setelah rilis: menggeser semua jadwal kata harian.
export const EPOCH_DATE = '2026-12-14';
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

export const TEMA_LABELS = {
  kuliner: 'Kuliner', daerah: 'Daerah', hewan: 'Hewan', profesi: 'Profesi', olahraga: 'Olahraga',
};
