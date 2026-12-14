"""Isi otomatis kolom 'setuju' di tools/review-*.csv sebagai titik awal review manual.

Sebuah kata ditolak jika salah satu aturan berikut berlaku (untuk Imbuhan, akarnya juga dicek):
- rasio frekuensi Indonesia/Inggris < MIN_ID_EN_RATIO. Korpus subtitle Indonesia dan Inggris
  berasal dari film yang sama, jadi nama asing dan kata Inggris punya rasio ~1, sedangkan
  kata Indonesia jauh di atasnya.
- mengandung huruf q atau x
- diawali 'ng' atau ada di SLANG (bentuk cakapan)
Lalu MAX_APPROVED kata teratas (urut frekuensi) yang lolos diberi 'y'.

Pemakaian:
  curl -L -o tools/en_50k.txt https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt
  python3 tools/prefill_review.py
"""
import csv
from collections import Counter
from pathlib import Path

from build_wordlist import FREQ_FILE, MODE_LENGTHS, TOOLS

EN_FILE = TOOLS / 'en_50k.txt'
MIN_ID_EN_RATIO = 10
MAX_APPROVED = 1000  # ekor daftar (frekuensi rendah) banyak berisi typo/nama; 1000 hari ≈ 2,7 tahun
SLANG = {
    'nggak', 'enggak', 'gimana', 'kayak', 'udah', 'emang', 'banget', 'pengen', 'doang',
    'cuman', 'bego', 'kalo', 'gitu', 'gini', 'kenapa', 'beneran', 'makasih', 'subtitle',
}


def load_counts(path):
    counts = {}
    for line in Path(path).read_text(encoding='utf-8').splitlines():
        parts = line.split()
        if len(parts) == 2:
            counts[parts[0]] = int(parts[1])
    return counts


def make_ratio(id_counts, en_counts):
    id_total, en_total = sum(id_counts.values()), sum(en_counts.values())

    def ratio(word):
        if word not in en_counts:
            return float('inf')
        return (id_counts.get(word, 0) / id_total) / (en_counts[word] / en_total)

    return ratio


def reject_reason(word, ratio):
    if set(word) & {'q', 'x'}:
        return 'huruf q/x'
    if word.startswith('ng') or word in SLANG:
        return 'cakapan'
    if ratio(word) < MIN_ID_EN_RATIO:
        return 'asing/nama'
    return None


def prefill(rows, ratio, limit=MAX_APPROVED):
    """Kembalikan (baris baru, Counter alasan penolakan)."""
    out, reasons, approved = [], Counter(), 0
    for row in rows:
        row = dict(row)
        reason = reject_reason(row['kata'], ratio)
        if reason is None and row.get('akar'):
            reason = reject_reason(row['akar'], ratio)
        if reason:
            reasons[reason] += 1
        ok = reason is None and approved < limit
        row['setuju'] = 'y' if ok else ''
        approved += ok
        out.append(row)
    return out, reasons


def main():
    ratio = make_ratio(load_counts(FREQ_FILE), load_counts(EN_FILE))
    for mode in MODE_LENGTHS:
        path = TOOLS / f'review-{mode}.csv'
        with open(path, newline='', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            fields, rows = reader.fieldnames, list(reader)
        rows, reasons = prefill(rows, ratio)
        with open(path, 'w', newline='', encoding='utf-8') as f:
            writer = csv.DictWriter(f, fieldnames=fields)
            writer.writeheader()
            writer.writerows(rows)
        approved = sum(r['setuju'] == 'y' for r in rows)
        print(f'{path.name}: {approved} disetujui; ditolak {dict(reasons)}')


if __name__ == '__main__':
    main()
