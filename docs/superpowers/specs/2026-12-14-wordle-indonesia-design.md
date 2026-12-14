# Kata Harian — Wordle Bahasa Indonesia (Design Spec)

- **Tanggal:** 2026-12-14
- **Status:** Desain disetujui, menunggu review spec
- **Repo target:** `IchigoSky21/wordle` (https://github.com/IchigoSky21/wordle), di-deploy ke GitHub Pages

## 1. Tujuan

Game tebak kata bergaya Wordle dalam Bahasa Indonesia. Situsnya statis (tanpa backend) dan bisa dimainkan siapa saja lewat link. Fiturnya: kata harian berbasis tanggal, statistik lokal, dan share.

**Kriteria sukses**
- Semua pemain mendapat kata yang sama untuk mode yang sama pada tanggal WIB yang sama.
- Game berjalan penuh dari GitHub Pages tanpa build step.
- Logika inti (`engine`, `daily`, `stats`) lulus `node --test` tanpa dependensi eksternal.
- Nyaman dimainkan di layar selebar 360px.

## 2. Lingkup

**Masuk v1:**
- Mode daily: Mudah, Sulit, Imbuhan
- Mode latihan: Tema
- Statistik di localStorage
- Share emoji dan PNG
- Mode kontras tinggi
- Tema gelap/terang

**Tidak masuk v1:** hard mode, export/import statistik, share GIF, backend/leaderboard, anti-cheat.

## 3. Mode permainan

| Mode | Panjang kata | Percobaan | Sumber jawaban | Jenis |
|---|---|---|---|---|
| Mudah | 5 | 6 | Kata umum berfrekuensi tinggi | Daily |
| Sulit | 7–8 | 6 | Kata umum **tanpa** imbuhan | Daily |
| Imbuhan | 7–9 | 6 | Kata berimbuhan (awalan, akhiran, atau keduanya) | Daily |
| Tema | 5–8 | 6 | Daftar kurasi per kategori: Kuliner, Daerah, Istilah IT | Latihan (acak, tanpa batas) |

Aturan pewarnaannya sama dengan Wordle standar:
- **Hijau:** huruf dan posisinya benar.
- **Kuning:** huruf ada di jawaban, tetapi di posisi lain.
- **Abu-abu:** huruf tidak ada di jawaban.

Ketentuan tambahan:
- Di mode Sulit dan Imbuhan, jumlah kolom papan mengikuti panjang jawaban hari itu (maksimal 9).
- Setelah mode Imbuhan selesai, layar hasil menampilkan uraian morfologinya, misalnya `makanan = makan + -an`.

## 4. Data kata

### 4.1 Sumber dan lisensi
- Kandidat kata diambil dari `hermitdave/FrequencyWords`, file `content/2018/id/id_50k.txt` (CC-BY-SA-4.0).
- `data/LICENSE-DATA` (CC-BY-SA-4.0) memuat atribusi untuk data tersebut. Kodenya berlisensi MIT.
- Dump KBBI atau hasil reverse-engineering aplikasi resmi tidak boleh dipakai.

### 4.2 Pipeline (`tools/build_wordlist.py`, dijalankan lokal)
1. Ambil kata yang cocok dengan pola `^[a-z]+$` dan panjangnya 5–9 huruf.
2. Buang kata yang ada di `tools/blocklist.txt` (nama diri, kata kasar, slang, singkatan).
3. Deteksi imbuhan dengan heuristik:
   - Awalan: `me(m|n|ny|ng)?-`, `ber-`, `di-`, `ter-`, `pe(m|n|ny|ng|r)?-`, `ke-`, `se-`.
   - Akhiran: `-kan`, `-an`, `-i`.
   - Konfiks: `ke-…-an`, `pe-…-an`, `per-…-an`.
   - Sebuah kata hanya dihitung berimbuhan jika sisa katanya ada di himpunan kata dasar kandidat.
   - Partikel `-nya`, `-lah`, `-kah`, dan `-pun` tidak dihitung sebagai imbuhan. Kata yang mengandung partikel dibuang dari daftar jawaban.
4. Hasilkan `tools/review-{mode}.csv` dengan kolom `kata, frekuensi, akar, imbuhan, setuju`. Pengguna mengisi kolom `setuju` secara manual.
5. Bangun file JSON final dari CSV yang sudah direview:
   - `data/answers-mudah.json` dan `data/answers-sulit.json`: diacak dengan seed tetap, lalu di-encode.
   - `data/answers-imbuhan.json`: sama, berisi `{kata, akar, imbuhan}` per entri.
   - `data/valid-{n}.json` untuk n = 5 sampai 9: daftar tebakan valid yang lebih longgar dan mencakup semua jawaban, termasuk semua kata di `tema.json`.
   - `data/tema.json`: `{kategori: [kata, ...]}`, dikurasi manual, 50–100 kata per kategori.

Target: sekitar 1.500 jawaban per mode daily.

### 4.3 Encoding jawaban
Jawaban disimpan sebagai base64 dari hasil XOR dengan kunci konstan, supaya tidak terbaca sekilas dari source. Ini **bukan** anti-cheat, dan README menyebutkannya secara terbuka.

## 5. Arsitektur

Vanilla JS dengan ES modules, tanpa build step dan tanpa dependensi runtime.

```
index.html
css/style.css
js/
  config.js    # EPOCH_DATE, kunci XOR, konstanta mode
  engine.js    # evaluasi tebakan & state permainan (murni, tanpa DOM)
  daily.js     # tanggal WIB → nomor hari → jawaban
  stats.js     # baca/tulis statistik & progres (storage diinjeksi)
  share.js     # teks emoji & PNG via canvas
  words.js     # fetch & decode file data
  ui.js        # papan, keyboard, modal, toast
  main.js      # menghubungkan semua modul
data/
tools/build_wordlist.py
tools/blocklist.txt
tests/*.test.js
README.md
LICENSE
data/LICENSE-DATA
```

Batas antarmodul:
- `engine.js`, `daily.js`, dan `stats.js` tidak menyentuh DOM, sehingga bisa dites di Node.
- `stats.js` menerima objek storage sebagai parameter, sehingga bisa dites dengan storage tiruan.
- `ui.js` hanya merender state dan meneruskan input ke `main.js`.

### 5.1 `engine.js`

**`evaluateGuess(guess, answer)`** menghasilkan `Array<'correct'|'present'|'absent'>` dalam dua lintasan:
1. Lintasan 1: tandai `correct` dan hitung huruf jawaban yang tersisa.
2. Lintasan 2: tandai `present` hanya selama huruf itu masih tersisa. Cara ini menangani huruf ganda dengan benar.

**`createGame({answer, maxGuesses, isValid})`** membuat state awal.

**`submitGuess(state, guess)`** mengembalikan `{state, error?}`. Nilai `error` yang mungkin:
- `'too-short'`
- `'not-in-list'`
- `'game-over'`

State bersifat immutable dan bisa diserialisasi ke JSON.

### 5.2 `daily.js`
- `wibDateString(now: Date)` mengembalikan `YYYY-MM-DD` dalam zona `Asia/Jakarta`, memakai `Intl.DateTimeFormat`.
- `dayNumber(dateStr)` menghitung `max(1, floor((Date.UTC(tanggal) − Date.UTC(EPOCH_DATE)) / 86400000) + 1)`.
- `dailyAnswer(list, dayNumber)` mengembalikan `list[(dayNumber − 1) % list.length]`.
- `EPOCH_DATE` di `config.js` diisi tanggal deploy publik pertama.
  - Nilai ini tidak boleh diubah setelah rilis, karena perubahan akan menggeser seluruh jadwal.

### 5.3 `stats.js`

**Kunci storage:**

| Kunci | Isi |
|---|---|
| `kataid:v1:stats:{mode}` | `{played, wins, currentStreak, maxStreak, dist:[6], lastPlayedDay, lastWonDay}` |
| `kataid:v1:state:{mode}` | `{day, game}`, yaitu progres hari ini |
| `kataid:v1:settings` | `{theme, highContrast}` |

**Aturan streak:**
- Menang di hari `d` dan `lastWonDay === d − 1`: streak bertambah 1.
- Menang di kondisi lain: streak menjadi 1.
- Kalah: streak menjadi 0.

**Ketentuan lain:**
- Hari yang sama tidak dicatat dua kali. Pengecekannya lewat `lastPlayedDay`.
- Data korup (gagal di-parse) diganti nilai default tanpa melempar error.
- Jika storage tidak tersedia, semua operasi menjadi no-op dan `available = false`.
- Mode Tema tidak menyimpan statistik maupun progres.

### 5.4 `share.js`

**Format teks:**
```
Kata Harian #{n} · {Mode} {x|X}/6
{grid emoji}
{URL situs}
```

Mode Tema tidak punya nomor hari, sehingga baris judulnya menjadi `Latihan · Tema {Kategori} {x|X}/6`.

**Emoji:**
- Normal: 🟩🟨⬛
- Kontras tinggi: 🟧🟦⬛

**Share teks** dicoba berurutan:
1. `navigator.share({text})`
2. `navigator.clipboard.writeText`
3. `<textarea>` yang bisa diseleksi manual

**PNG:**
- Dibuat lewat canvas dengan lebar 1080px.
- Isinya judul, mode, nomor, tanggal, dan kotak warna **tanpa huruf**.
- Jika `navigator.canShare({files})` didukung, PNG dibagikan sebagai file. Jika tidak, PNG diunduh sebagai `kata-harian-{mode}-{n}.png`.

## 6. UI & aksesibilitas
- Header berisi pemilih mode (Mudah, Sulit, Imbuhan, Tema), tombol bantuan, statistik, dan pengaturan.
- Keyboard di layar memakai layout QWERTY lengkap 26 huruf, ditambah Enter dan Hapus. Input dari keyboard fisik juga didukung.
- Ukuran kotak papan dihitung dari lebar viewport dan jumlah kolom, sehingga 9 kolom tetap muat di 360px.
- Hasil setiap tebakan diumumkan lewat region `aria-live`.
- Warna bukan satu-satunya penanda: huruf tetap terlihat dan label ARIA menyebut status tiap kotak.
- Tema gelap/terang mengikuti `prefers-color-scheme` secara default.
- Mode kontras tinggi tersedia di pengaturan.
- Animasi dimatikan jika `prefers-reduced-motion` aktif.

## 7. Error handling

| Kondisi | Perilaku |
|---|---|
| Tebakan kurang huruf | Toast "Hurufnya kurang", baris bergetar |
| Tebakan tidak ada di daftar | Toast "Tidak ada di daftar kata", baris bergetar |
| File data gagal dimuat | Pesan error dengan tombol "Muat ulang" |
| localStorage tidak tersedia | Game tetap jalan, dengan catatan "Statistik tidak tersimpan" |
| Tanggal WIB berganti saat tab terbuka | Dicek saat `visibilitychange`, lalu muncul tombol "Kata baru tersedia" |
| Share/clipboard ditolak | Teks pindah ke textarea, PNG diunduh |

## 8. Testing

Semua tes dijalankan dengan `node --test tests/`, tanpa dependensi.

**`engine.test.js`**
- Huruf ganda: jawaban `makan` dengan tebakan `aaaaa` dan `kakak`.
- Menang, dan kalah di tebakan ke-6.
- Kata 5 huruf dan 9 huruf.
- Error `too-short`, `not-in-list`, dan `game-over`.

**`daily.test.js`**
- Pukul 23:59 dan 00:00 WIB menghasilkan nomor hari yang berbeda.
- `Date` yang sama menghasilkan hari yang sama di zona waktu mana pun.
- Tanggal sebelum epoch menghasilkan #1.
- Wrap-around modulo.

**`stats.test.js`**
- Streak naik, putus, dan reset setelah kalah.
- Pencatatan ganda di hari yang sama ditolak.
- JSON korup.
- Storage tidak tersedia.

**`data.test.js`**
- Setiap jawaban ada di `valid-{n}`.
- Panjang kata sesuai mode.
- Tidak ada duplikat.
- Hasil decode hanya berisi huruf a–z.

**Cek manual:** Chrome desktop, emulasi lebar 360px, dan share di HP Android.

## 9. Deploy

GitHub Pages dari branch `main` (root), tanpa workflow build.

README memuat:
- Cara main
- Sumber data dan atribusinya
- Catatan bahwa jawaban bisa dilihat lewat source
- Cara menjalankan tes
