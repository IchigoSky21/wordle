# Kata Harian — Wordle Bahasa Indonesia

[![Tes](https://github.com/IchigoSky21/wordle/actions/workflows/tests.yml/badge.svg)](https://github.com/IchigoSky21/wordle/actions/workflows/tests.yml)

Game tebak kata Bahasa Indonesia, statis tanpa backend. Main di: https://ichigosky21.github.io/wordle/

## Mode
- **Mudah**: kata 5 huruf (harian)
- **Sulit**: kata dasar 7–8 huruf (harian)
- **Imbuhan**: kata berimbuhan 7–9 huruf, dengan uraian akar dan imbuhan setelah selesai (harian)
- **Tema**: latihan bebas per kategori (Kuliner, Daerah, Hewan, Profesi, Olahraga)

Kata harian berganti pukul 00.00 WIB dan sama untuk semua pemain. Setelah selesai, pemain bisa **Latihan kata acak** atau **Ulang kata hari ini**; ronde tambahan ini tidak dicatat di statistik. Di HP, pemain bisa memilih keyboard bawaan HP (Pengaturan → Keyboard, atau tombol di bawah papan). Statistik disimpan di `localStorage` browser masing-masing.

## Fitur lain
- Setelah selesai: tautan **Arti di KBBI** (KBBI Daring resmi) dan **Laporkan kata** (membuka GitHub Issue yang sudah terisi).
- **Offline**: setelah dibuka sekali, game tetap bisa dimainkan tanpa internet (service worker `sw.js`, daftar file di `precache.json`). Saat online, selalu memuat versi terbaru.
- Setiap file JS/data baru wajib dimasukkan ke `precache.json`; tes `tests/precache.test.js` akan gagal jika lupa.

## Catatan kejujuran
Jawaban di-encode ringan (XOR + base64) supaya tidak terbaca sekilas. Ini **bukan** pengaman anti-curang: siapa pun bisa melihat jawaban lewat DevTools.

## Pengembangan
Tidak ada dependensi dan tidak ada build step.

```bash
python3 -m http.server 8000           # buka http://localhost:8000
npm test                              # tes JS (Node 22+)
python3 -m unittest discover -s tools # tes pipeline data
```

### Membangun ulang daftar kata
```bash
curl -L -o tools/id_50k.txt https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/id/id_50k.txt
curl -L -o tools/en_50k.txt https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt
python3 tools/build_wordlist.py candidates   # buat tools/review-*.csv
python3 tools/prefill_review.py              # isi otomatis kolom 'setuju' (1000 per mode)
# periksa dan koreksi kolom 'setuju', 'akar', 'imbuhan' secara manual
python3 tools/build_wordlist.py build
```

## Lisensi
- Kode: MIT (lihat `LICENSE`).
- Data kata: diturunkan dari [FrequencyWords](https://github.com/hermitdave/FrequencyWords) oleh Hermit Dave, CC BY-SA 4.0 (lihat `data/LICENSE-DATA`).
