import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_wordlist import encode, analyze, has_particle, affix_label, select_candidates, build_outputs  # noqa: E402

ROOTS = {'makan', 'jalan', 'tulis', 'kirim', 'pakai', 'sapu', 'main', 'pelajar', 'rumah', 'sekolah', 'dengan', 'pikir'}


class EncodeTest(unittest.TestCase):
    def test_vectors_match_js(self):
        self.assertEqual(encode('makan'), 'BgAfAAY=')
        self.assertEqual(encode('berjalan'), 'CQQGCwkNEwc=')


class AnalyzeTest(unittest.TestCase):
    def test_suffix(self):
        self.assertEqual(analyze('makanan', ROOTS), ('makan', '-an'))

    def test_prefix(self):
        self.assertEqual(analyze('berjalan', ROOTS), ('jalan', 'ber-'))

    def test_nasal_assimilation(self):
        self.assertEqual(analyze('menulis', ROOTS), ('tulis', 'me-'))
        self.assertEqual(analyze('mengirim', ROOTS), ('kirim', 'me-'))
        self.assertEqual(analyze('memakai', ROOTS), ('pakai', 'me-'))
        self.assertEqual(analyze('menyapu', ROOTS), ('sapu', 'me-'))

    def test_prefers_shortest_root(self):
        roots = ROOTS | {'jauh', 'menjauh', 'temu', 'temukan'}
        self.assertEqual(analyze('menjauhi', roots), ('jauh', 'me-…-i'))
        self.assertEqual(analyze('menemukan', roots), ('temu', 'me-…-kan'))

    def test_confix(self):
        self.assertEqual(analyze('perjalanan', ROOTS), ('jalan', 'per-…-an'))

    def test_not_affixed(self):
        self.assertIsNone(analyze('pelangi', ROOTS))
        self.assertIsNone(analyze('jalan', ROOTS))

    def test_particles(self):
        self.assertTrue(has_particle('rumahnya', ROOTS))
        self.assertFalse(has_particle('sekolah', ROOTS))
        self.assertFalse(has_particle('langkah', ROOTS))

    def test_clitics(self):
        self.assertTrue(has_particle('denganmu', ROOTS))
        self.assertTrue(has_particle('rumahku', ROOTS))
        self.assertTrue(has_particle('kupikir', ROOTS))
        self.assertFalse(has_particle('buku', ROOTS))

    def test_affix_label(self):
        self.assertEqual(affix_label('ber', ''), 'ber-')
        self.assertEqual(affix_label('', 'an'), '-an')
        self.assertEqual(affix_label('ke', 'an'), 'ke-…-an')


class CandidatesTest(unittest.TestCase):
    # Urut frekuensi menurun, seperti file korpus. 'sepert' = typo langka (di bawah ROOT_MIN_COUNT).
    FREQ = [('makan', 4000), ('rumah', 3900), ('jalan', 3800), ('seperti', 3500), ('milik', 3000),
            ('dengan', 2500), ('berjalan', 2000), ('memiliki', 1900), ('jembatan', 1500),
            ('rumahnya', 900), ('denganmu', 800), ('bangsat', 500), ('sepert', 60)]

    def test_select_candidates(self):
        out = select_candidates(self.FREQ, {'bangsat'})
        words = {m: [r[0] for r in rows] for m, rows in out.items()}
        self.assertEqual(words['mudah'], ['makan', 'rumah', 'jalan', 'milik'])
        self.assertEqual(words['imbuhan'], ['berjalan', 'memiliki'])
        self.assertEqual(words['sulit'], ['seperti', 'jembatan'])
        self.assertEqual(out['imbuhan'][0][2:], ('jalan', 'ber-'))
        self.assertEqual(out['imbuhan'][1][2:], ('milik', 'me-…-i'))

    def test_build_outputs(self):
        approved = {
            'mudah': [{'kata': 'makan'}, {'kata': 'rumah'}],
            'sulit': [{'kata': 'jembatan'}],
            'imbuhan': [{'kata': 'berjalan', 'akar': 'jalan', 'imbuhan': 'ber-'}],
        }
        out = build_outputs(self.FREQ, {'bangsat'}, {'kuliner': ['rendang']}, approved)
        self.assertEqual(sorted(out['answers-mudah.json']), sorted([encode('makan'), encode('rumah')]))
        self.assertEqual(out['answers-imbuhan.json'], [{'w': encode('berjalan'), 'r': encode('jalan'), 'a': 'ber-'}])
        self.assertIn('rendang', out['valid-7.json'])
        self.assertIn('jembatan', out['valid-8.json'])
        self.assertNotIn('bangsat', out['valid-7.json'])

    def test_build_outputs_rejects_wrong_length(self):
        approved = {'mudah': [{'kata': 'jembatan'}], 'sulit': [], 'imbuhan': []}
        with self.assertRaises(ValueError):
            build_outputs(self.FREQ, set(), {}, approved)


if __name__ == '__main__':
    unittest.main()
