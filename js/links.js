export const REPO_URL = 'https://github.com/IchigoSky21/wordle';

// Hanya tautan ke KBBI Daring resmi; isi KBBI tidak disalin (hak cipta Badan Bahasa).
// Domain lama kbbi.kemdikbud.go.id sudah diganti sejak kementerian berganti nama (Kemendikdasmen).
export function kbbiUrl(word) {
  return `https://kbbi.kemendikdasmen.go.id/entri/${encodeURIComponent(word)}`;
}

// Tautan "issue baru" GitHub yang sudah terisi, untuk melaporkan kata atau uraian imbuhan yang keliru.
export function reportIssueUrl({ word, modeLabel, puzzle, breakdown, date }) {
  const lines = [
    `**Kata:** ${word}`,
    `**Mode:** ${modeLabel}`,
    `**Puzzle:** ${puzzle}`,
    ...(breakdown ? [`**Uraian:** ${breakdown}`] : []),
    `**Tanggal (WIB):** ${date}`,
    '',
    '**Masalahnya** (centang yang sesuai):',
    '- [ ] Bukan kata baku / jarang dipakai',
    '- [ ] Nama diri, kata asing, atau tidak pantas',
    '- [ ] Uraian akar/imbuhan salah',
    '- [ ] Lainnya',
    '',
    '**Keterangan tambahan:**',
    '',
  ];
  const params = new URLSearchParams({ title: `Laporan kata: ${word.toUpperCase()} (${modeLabel})`, body: lines.join('\n') });
  return `${REPO_URL}/issues/new?${params}`;
}
