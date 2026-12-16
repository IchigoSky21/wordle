<h1 align="center">Kata Harian</h1>

<p align="center">
  <b>Wordle berbahasa Indonesia bernuansa Nusantara.</b><br>
  Tebak kata dalam 6 kesempatan, dengan kata harian baru setiap pukul 00.00 WIB.
</p>

<p align="center">
  <a href="https://ichigosky21.github.io/wordle/"><img alt="Main sekarang" src="https://img.shields.io/badge/%E2%96%B6%20Main%20sekarang-ichigosky21.github.io%2Fwordle-b5532c?style=for-the-badge"></a>
</p>

<p align="center">
  <a href="https://github.com/IchigoSky21/wordle/actions/workflows/tests.yml"><img alt="Tes" src="https://github.com/IchigoSky21/wordle/actions/workflows/tests.yml/badge.svg"></a>
  <img alt="Tanpa dependensi" src="https://img.shields.io/badge/dependensi-0-7a6656?style=flat-square">
  <img alt="Vanilla JS" src="https://img.shields.io/badge/vanilla-JS-c9952b?style=flat-square">
  <a href="LICENSE"><img alt="Lisensi kode: MIT" src="https://img.shields.io/badge/kode-MIT-4e7d3a?style=flat-square"></a>
  <a href="data/LICENSE-DATA"><img alt="Lisensi data: CC BY-SA 4.0" src="https://img.shields.io/badge/data-CC%20BY--SA%204.0-b5532c?style=flat-square"></a>
</p>

<p align="center">
  <img src="docs/screenshots/preview.png" alt="Tampilan Kata Harian: papan permainan, dialog statistik, dan pengaturan mode gelap" width="860">
</p>

---

## Cara main

Tebak kata dalam **6 kesempatan**. Setiap tebakan harus kata yang ada di daftar. Setelah menekan Enter, warna kotak menunjukkan seberapa dekat tebakanmu:

| Warna | Arti |
|:---:|---|
| 🟩 | Huruf **ada** dan posisinya **benar** |
| 🟨 | Huruf **ada**, tetapi posisinya **salah** |
| ⬛ | Huruf **tidak ada** di jawaban |

Kata harian **sama untuk semua pemain**, sehingga hasilnya bisa dibandingkan dengan teman.

## Mode permainan

| Mode | Panjang kata | Jenis | Keterangan |
|---|:---:|:---:|---|
| **Mudah** | 5 | Harian | Kata umum sehari-hari |
| **Sulit** | 7–8 | Harian | Kata dasar yang lebih panjang |
| **Imbuhan** | 7–9 | Harian | Kata berimbuhan, lengkap dengan uraiannya, misalnya `berjalan = ber- + jalan` |
| **Tema** | 5–8 | Latihan | Kuliner, Daerah, Hewan, Profesi, Olahraga |

Setelah menyelesaikan mode harian, kamu bisa **Latihan kata acak** atau **Ulang kata hari ini**. Ronde tambahan ini tidak dicatat di statistik.

## Fitur

- **Statistik dan streak per mode**, disimpan di browser (`localStorage`), lengkap dengan distribusi tebakan dan hitung mundur ke kata berikutnya.
- **Bagikan hasil** sebagai emoji 🟩🟨⬛ atau gambar PNG. Gambarnya tanpa huruf, jadi tidak membocorkan jawaban.
- **Bisa dimainkan offline** setelah dibuka sekali. Saat online, selalu memuat versi terbaru.
- **Keyboard game atau keyboard bawaan HP**, bisa dipilih di Pengaturan.
- **Arti di KBBI**: tautan langsung ke [KBBI Daring](https://kbbi.kemendikdasmen.go.id/) resmi untuk kata yang baru ditebak.
- **Laporkan kata**: membuka GitHub Issue yang sudah terisi kalau ada kata atau uraian imbuhan yang keliru.
- **Ramah aksesibilitas**: mode gelap, mode kontras tinggi (oranye/biru), label untuk pembaca layar, dan menghormati `prefers-reduced-motion`.

## Cara kerja singkat

<details>
<summary><b>Kata harian</b></summary>

Nomor hari dihitung dari tanggal **WIB (Asia/Jakarta)** sejak `EPOCH_DATE` di `js/config.js`. Karena itu semua pemain, dari zona waktu mana pun, mendapat kata yang sama. Urutan jawaban sudah diacak sekali saat build dengan seed tetap, dan jawaban disimpan ter-encode (XOR + base64).

> ⚠️ `EPOCH_DATE` tidak boleh diubah setelah rilis, karena mengubahnya akan menggeser jadwal semua pemain.
</details>

<details>
<summary><b>Asal daftar kata</b></summary>

Kandidat diambil dari korpus frekuensi [FrequencyWords](https://github.com/hermitdave/FrequencyWords) (subtitle film), lalu disaring:

1. hanya huruf a–z dengan panjang 5–9;
2. buang kata kasar, cakapan, nama, dan kata asing. Nama dan kata asing dideteksi dengan membandingkan frekuensi kata di korpus Indonesia dan Inggris;
3. deteksi imbuhan (awalan, akhiran, konfiks, dan peluluhan me-/pe-);
4. review manual lewat CSV, 1.000 jawaban per mode.

Daftar tebakan valid sengaja dibuat lebih longgar daripada daftar jawaban.
</details>

<details>
<summary><b>Offline</b></summary>

`sw.js` adalah service worker *network-first*: saat online, game selalu mengambil versi terbaru dari server; saat offline atau koneksi lambat, game memakai cache. Daftar file yang di-cache ada di `precache.json`.
</details>

## Struktur proyek

```
├── index.html            # halaman game
├── css/style.css         # gaya (palet Nusantara, mode gelap)
├── js/
│   ├── engine.js         # logika tebakan & pewarnaan (tanpa DOM)
│   ├── daily.js          # tanggal WIB → nomor hari → jawaban
│   ├── stats.js          # statistik, streak, progres, pengaturan
│   ├── words.js          # memuat & men-decode data kata
│   ├── share.js          # teks emoji & gambar PNG
│   ├── links.js          # tautan KBBI & laporan kata
│   ├── ui.js / main.js   # tampilan & alur aplikasi
│   └── config.js         # konstanta (EPOCH_DATE, mode, tema)
├── data/                 # jawaban, daftar tebakan valid, tema
├── sw.js, precache.json  # mode offline
├── tools/                # pipeline daftar kata (Python, stdlib saja)
└── tests/                # tes Node (node:test)
```

## Pengembangan

Tidak ada dependensi dan tidak ada build step. Yang dibutuhkan hanya Node 22+ (untuk tes) dan Python 3.

```bash
python3 -m http.server 8000             # jalankan lokal, buka http://localhost:8000
npm test                                # tes JavaScript
python3 -m unittest discover -s tools   # tes pipeline daftar kata
```

Setiap push dan upload otomatis dites oleh GitHub Actions (badge **Tes** di atas).

> 💡 Menambah file JS atau data baru? Cantumkan juga di `precache.json`. Kalau lupa, tes `tests/precache.test.js` akan gagal, sehingga mode offline tidak rusak diam-diam.

<details>
<summary><b>Membangun ulang daftar kata</b></summary>

```bash
curl -L -o tools/id_50k.txt https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/id/id_50k.txt
curl -L -o tools/en_50k.txt https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt
python3 tools/build_wordlist.py candidates   # buat tools/review-*.csv
python3 tools/prefill_review.py              # isi otomatis kolom 'setuju' (1000 per mode)
# periksa dan koreksi kolom 'setuju', 'akar', 'imbuhan' secara manual
python3 tools/build_wordlist.py build        # tulis data/*.json
```

Setelah build, pastikan `git diff data/answers-*.json` kosong, kecuali kamu memang sengaja mengubah daftar jawaban.
</details>

## Kontribusi

Menemukan kata yang aneh, tidak baku, atau uraian imbuhan yang keliru? Tekan **Laporkan kata** di layar hasil, atau [buka issue](https://github.com/IchigoSky21/wordle/issues/new). Pull request juga sangat diterima.

## Catatan

Jawaban di-encode ringan supaya tidak terbaca sekilas dari source. Ini **bukan** pengaman anti-curang: siapa pun yang membuka DevTools tetap bisa melihatnya.

## Lisensi

- **Kode**: [MIT](LICENSE) © 2026 IchigoSky21.
- **Data kata** (`data/`, kecuali `tema.json`): diturunkan dari [FrequencyWords](https://github.com/hermitdave/FrequencyWords) oleh Hermit Dave dan dirilis ulang di bawah [CC BY-SA 4.0](data/LICENSE-DATA).
- **KBBI** hanya ditautkan, isinya tidak disalin. Hak cipta KBBI ada pada Badan Pengembangan dan Pembinaan Bahasa.
