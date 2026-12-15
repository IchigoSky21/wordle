import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const list = JSON.parse(readFileSync(new URL('precache.json', root), 'utf8'));

test('semua file di precache.json ada (cache.addAll gagal total jika satu saja 404)', () => {
  for (const path of list) {
    if (path === './') continue;
    assert.ok(existsSync(new URL(path, root)), `tidak ada: ${path}`);
  }
});

test('precache.json memuat halaman, semua modul JS, dan semua file data', () => {
  for (const must of ['./', 'index.html', 'css/style.css']) assert.ok(list.includes(must), `kurang: ${must}`);
  for (const dir of ['js', 'data']) {
    for (const f of readdirSync(new URL(`${dir}/`, root))) {
      if (/\.(js|json)$/.test(f)) assert.ok(list.includes(`${dir}/${f}`), `kurang: ${dir}/${f}`);
    }
  }
});
