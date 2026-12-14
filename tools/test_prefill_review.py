import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from prefill_review import make_ratio, reject_reason, prefill  # noqa: E402

ID = {'yang': 100000, 'salah': 3000, 'rumah': 2000, 'jalan': 1500, 'berjalan': 900, 'danny': 500, 'hotel': 400, 'nggak': 300}
EN = {'salah': 1, 'danny': 400, 'hotel': 380, 'the': 100000}
RATIO = make_ratio(ID, EN)


class PrefillTest(unittest.TestCase):
    def test_ratio_separates_indonesian_from_foreign(self):
        self.assertGreater(RATIO('salah'), 10)
        self.assertEqual(RATIO('rumah'), float('inf'))
        self.assertLess(RATIO('danny'), 10)

    def test_reject_reasons(self):
        self.assertIsNone(reject_reason('rumah', RATIO))
        self.assertEqual(reject_reason('danny', RATIO), 'asing/nama')
        self.assertEqual(reject_reason('nggak', RATIO), 'cakapan')
        self.assertEqual(reject_reason('taqwa', RATIO), 'huruf q/x')

    def test_prefill_respects_limit_and_checks_root(self):
        rows = [
            {'kata': 'salah', 'akar': '', 'setuju': ''},
            {'kata': 'danny', 'akar': '', 'setuju': ''},
            {'kata': 'rumah', 'akar': '', 'setuju': ''},
            {'kata': 'jalan', 'akar': '', 'setuju': ''},
        ]
        out, reasons = prefill(rows, RATIO, limit=2)
        self.assertEqual([r['setuju'] for r in out], ['y', '', 'y', ''])
        self.assertEqual(reasons['asing/nama'], 1)
        imb, _ = prefill([{'kata': 'berhotel', 'akar': 'hotel', 'setuju': ''}], RATIO)
        self.assertEqual(imb[0]['setuju'], '')


if __name__ == '__main__':
    unittest.main()
