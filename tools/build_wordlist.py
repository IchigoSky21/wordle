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
    """Kembalikan (akar, label) jika word = imbuhan + akar yang dikenal, selain itu None.

    Jika ada beberapa uraian, pilih akar terpendek: 'menjauhi' -> jauh (me-…-i), bukan menjauh (-i).
    """
    matches = []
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
                    matches.append((root, affix_label(label, suf)))
    return min(matches, key=lambda m: len(m[0])) if matches else None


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
