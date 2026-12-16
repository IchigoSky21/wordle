import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kbbiUrl, reportIssueUrl, REPO_URL } from '../js/links.js';

test('kbbiUrl menuju entri KBBI resmi', () => {
  assert.equal(kbbiUrl('rumah'), 'https://kbbi.kemendikdasmen.go.id/entri/rumah');
});

test('reportIssueUrl membuka issue baru berisi detail kata', () => {
  const url = new URL(reportIssueUrl({
    word: 'berjalan', modeLabel: 'Imbuhan', puzzle: '#3', breakdown: 'berjalan = ber- + jalan', date: '2026-12-16',
  }));
  assert.equal(`${url.origin}${url.pathname}`, `${REPO_URL}/issues/new`);
  assert.equal(url.searchParams.get('title'), 'Laporan kata: BERJALAN (Imbuhan)');
  const body = url.searchParams.get('body');
  for (const part of ['**Kata:** berjalan', '**Puzzle:** #3', '**Uraian:** berjalan = ber- + jalan', '- [ ] Uraian akar/imbuhan salah']) {
    assert.ok(body.includes(part), `body tidak memuat: ${part}`);
  }
});

test('reportIssueUrl tanpa uraian tidak menulis baris Uraian', () => {
  const body = new URL(reportIssueUrl({ word: 'rumah', modeLabel: 'Mudah', puzzle: 'Latihan', date: '2026-12-16' }))
    .searchParams.get('body');
  assert.ok(!body.includes('**Uraian:**'));
});
