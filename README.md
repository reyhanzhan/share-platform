> **Migrasi Neon Free tersedia:** lihat [neon/README.md](neon/README.md). Dokumentasi Supabase di bawah tetap berlaku untuk mode lama.

# Share Hub 📤

Tempel link live Anda → pilih platform → sebar. **Tanpa API, tanpa daftar developer, tanpa token.**

---

## Alurnya cuma 3 langkah

```
┌─────────────────────┐
│ 1. Tempel link live │  https://facebook.com/tokosaya/videos/123
└──────────┬──────────┘
           ▼
┌─────────────────────┐
│ 2. Pilih platform   │  ☑ WhatsApp  ☑ Facebook  ☑ Instagram  ☑ TikTok
└──────────┬──────────┘
           ▼
┌─────────────────────────────────────────────────────────┐
│ 3. Klik Bagikan                                         │
│                                                         │
│  WhatsApp  → terbuka, pesan siap → Anda pilih grup      │
│  Facebook  → dialog berbagi → Anda pilih Grup/Beranda   │
│  Instagram → caption disalin → tinggal tempel           │
│  TikTok    → caption disalin → tinggal tempel           │
└─────────────────────────────────────────────────────────┘
```

Caption dibuat otomatis dari template per platform, dan bisa diubah sebelum dikirim.

---

## Cara kerja tiap platform (apa adanya)

| Platform | Metode | Yang terjadi |
|---|---|---|
| **WhatsApp** | Link berbagi resmi (`api.whatsapp.com`) | Terbuka dengan pesan **sudah terisi penuh**. Anda tinggal pilih kontak atau grup, lalu Kirim. |
| **Facebook — beranda** | Dialog berbagi resmi (`sharer.php`) | Terbuka dengan link sudah terpasang, memposting ke **beranda Anda sendiri**. Caption ikut disalin karena Facebook tidak menerima teks lewat parameter link. |
| **Facebook — grup** | Buka grup langsung | Facebook **tidak punya** cara memposting ke grup lewat link berbagi. Jadi: daftarkan link grup Anda di menu Grup Facebook, lalu tiap grup dibuka bergantian dengan caption sudah tersalin — tinggal tempel lalu Posting. |
| **Instagram** | Salin + buka | Instagram **tidak menyediakan** link berbagi. Caption disalin otomatis, Instagram dibuka, Anda tinggal tempel di Story/Bio/keterangan. |
| **TikTok** | Salin + buka | Sama seperti Instagram — TikTok juga tidak menyediakan link berbagi. |

### Yang perlu diluruskan

Tanpa API, **tidak ada yang terkirim diam-diam di belakang layar**. Setiap platform akan menampilkan dialognya sendiri dan Anda yang menekan tombol kirim terakhir. Itu bukan kekurangan yang bisa ditambal — memang begitu aturan mainnya.

**Soal grup Facebook, sudah diverifikasi langsung:**

| Endpoint | Hasil pengujian |
|---|---|
| `sharer.php` | Komposer sederhana ke beranda sendiri — tidak ada opsi grup |
| `share.php` | Sama |
| `dialog/share` (dialog kaya yang punya opsi Grup) | **HTTP 500** tanpa `app_id` — wajib daftar aplikasi |

Karena itu grup ditangani lewat daftar link grup + buka-satu-per-satu. Cara ini justru lebih fleksibel: berlaku untuk grup mana pun yang Anda ikuti, tanpa batasan izin apa pun.

Kalau suatu saat Anda ingin benar-benar terkirim otomatis tanpa konfirmasi, itu butuh API di belakangnya — tapi bisa dirancang agar pengguna tidak pernah melihat token: cukup tombol "Hubungkan Facebook" → login → selesai.

---

## Satu tombol, bukan satu tombol per platform

Halaman Bagikan hanya punya **satu tombol**. Sekali tekan, tujuan pertama terbuka; tombol lalu berubah jadi `Lanjut → Facebook (2/7)`, dan seterusnya sampai habis.

```
   [ ➤  Lanjut → Grup · Jual Beli Jakarta  (4/7) ]
              ▬▬ ▬▬ ▬▬ ▬▬ · · ·
```

**Kenapa mengantre, bukan membuka semua tab sekaligus?** Karena clipboard hanya bisa memuat satu teks. Facebook, Instagram, TikTok, dan tiap grup semuanya butuh caption disalin, dan captionnya berbeda-beda. Kalau semua dibuka serentak, hanya satu yang dapat caption benar.

Kalau Anda tetap lebih suka diberondong, ubah **Pengaturan → Mode Tombol Bagikan → Semua sekaligus**.

---

## Menjalankan

```bash
npm run setup     # install dependency
npm run dev       # buka http://localhost:5173
```

Untuk pratinjau hasil build:

```bash
npm run build && npm run preview
```

**Prasyarat:** Node.js 20+ untuk membangun. Setelah di-build, aplikasi ini **murni statis** — HTML, CSS, dan JavaScript saja.

---

## Data dipakai bersama

Grup, judul, template, riwayat, dan pengaturan tersimpan di **Supabase** — satu tempat untuk semua orang. Seseorang menambahkan grup dari HP, rekannya membuka website dari laptop, daftarnya sudah ada di sana. Tidak perlu menambahkan ulang di tiap perangkat.

Aplikasinya sendiri tetap statis: tidak ada server yang harus Anda jalankan atau rawat. Browser berbicara langsung ke Supabase.

### Menyiapkannya (sekali saja, ±5 menit)

1. Buat project gratis di [supabase.com](https://supabase.com)
2. Menu **SQL Editor** → tempel seluruh isi [`supabase/schema.sql`](supabase/schema.sql) → **Run**
3. Menu **Project Settings → API** → salin **Project URL** dan kunci **anon public**
4. Salin `web/.env.example` menjadi `web/.env`, isi kedua nilainya:

```
VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=…
```

5. Sudah online di Vercel? Masukkan dua nilai yang sama di **Vercel → Settings → Environment Variables**, lalu deploy ulang.

Kunci **anon** memang dirancang untuk terbaca dari browser — itu perannya. Yang tidak boleh dipakai di sini adalah kunci **service_role**; aplikasi akan menolaknya dan memberi tahu Anda.

### Kalau kuncinya belum diisi

Aplikasi tetap jalan, hanya saja data berhenti di browser masing-masing (`localStorage`). Ada pemberitahuan kuning di atas setiap halaman dan penanda **"Hanya di perangkat ini"** di sebelah daftar yang bersangkutan, supaya tidak ada yang keliru mengira datanya sudah dibagi.

### Siapa yang boleh mengubah

Sesuai rancangan saat ini: **siapa saja yang membuka website**, tanpa login. Itu artinya siapa pun yang tahu alamatnya juga bisa menghapus. Kalau suatu saat perlu dikunci, ubah policy `sharehub_publik` di bagian bawah `supabase/schema.sql`.

Perubahan dari orang lain **langsung muncul** tanpa perlu muat ulang — daftar grup, judul, template, dan riwayat ikut menyesuaikan begitu ada yang menambah atau menghapus.

---

## Deploy

Sudah siap untuk Vercel, Netlify, Cloudflare Pages, atau GitHub Pages — konfigurasinya ada di `vercel.json`:

```
Build Command      : npm --prefix web install && npm --prefix web run build
Output Directory   : web/dist
```

Rewrite SPA sudah diatur supaya rute seperti `/grup` tetap terbuka saat di-refresh.

---

## Menu

| Menu | Isi |
|---|---|
| **Bagikan** | Halaman utama: tempel link, susun caption, **satu tombol** yang menyusuri semua tujuan, penanda mana yang sudah dibagikan |
| **Cari Grup** | Cari grup Facebook baru dengan filter **kategori** (Gaming, Jual Beli, Kuliner, Otomotif, …) dan **lokasi** (Seluruh Indonesia, kota, atau provinsi). Kata kuncinya dirakit, pencarian grup Facebook dibuka di tab baru, dan grup yang cocok bisa langsung disimpan ke daftar |
| **Grup Facebook** | Daftar grup (nama, kategori bisnis, link) + panduan cara mendapatkan link. Bisa filter per kategori, **impor dari CSV/Excel** dan unduh kembali sebagai CSV |
| **Template Pesan** | Format pesan per platform. Tulis bebas seperti mengetik chat; isian otomatis ditulis Bahasa Indonesia dalam kurung siku: `[Judul]` `[Deskripsi]` `[Link]` `[Brand]` `[Tanggal]` `[Jam]` |
| **Riwayat** | Catatan link apa saja yang pernah dibagikan dan ke platform mana |
| **Pengaturan** | Nama brand, platform yang tercentang secara default, tema gelap/terang |

---

## Menambah platform baru

Semua perilaku platform ada di **satu file**: `web/src/lib/core.js`.

Cukup tambahkan satu entri:

```js
{
  id: 'telegram',
  name: 'Telegram',
  color: '#229ED9',
  method: 'intent',        // 'intent' = punya link berbagi | 'copy' = salin lalu buka
  needsCopy: false,        // true bila caption perlu disalin dulu
  hint: 'Terbuka dengan pesan siap kirim.',
  steps: ['Telegram terbuka', 'Pilih chat tujuan', 'Tekan Kirim'],
  buildUrl: ({ caption, link }) =>
    `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(caption)}`,
}
```

Kartu pilihan di halaman Bagikan, tombolnya, panduan langkahnya, pilihan di Pengaturan, dan opsi di Template Pesan akan **muncul sendiri**. Tidak ada perubahan frontend yang diperlukan.

Contoh link berbagi platform lain yang bisa langsung dipakai:

| Platform | URL |
|---|---|
| Telegram | `https://t.me/share/url?url=…&text=…` |
| X / Twitter | `https://twitter.com/intent/tweet?text=…` |
| LINE | `https://social-plugins.line.me/lineit/share?url=…` |
| Email | `mailto:?subject=…&body=…` |
| SMS | `sms:?body=…` |

---

## Pengujian

```bash
npm test               # 151 uji logika inti (murni, tanpa browser)
npm run build
npm run test:e2e       # 114 uji antarmuka di browser sungguhan (butuh Chrome)
npm run test:platform  # 14 uji ke server WhatsApp/Facebook/Instagram/TikTok asli
```

`test:platform` butuh koneksi internet. Ia membuka URL berbagi ke server platform
sungguhan lalu memeriksa apakah link & caption diterima dengan benar.
**Tidak mengirim apa pun** — berhenti tepat sebelum tombol Kirim.

Uji E2E benar-benar membuka Chrome dan menekan setiap tombol. `window.open` dan clipboard **diintersep** sehingga bisa diverifikasi bahwa URL WhatsApp/Facebook dan isi caption yang disalin sudah benar — tanpa benar-benar membuka aplikasi luar.

Keduanya memakai database sementara, jadi data Anda tidak tersentuh.

---

## Struktur

```
Share Hub/
├── vercel.json                # konfigurasi deploy statis
├── supabase/schema.sql        # ← tabel + izin akses, jalankan sekali di Supabase
├── web/
│   ├── .env.example           # contoh pengisian kunci Supabase
│   └── src/
│       ├── App.jsx            # layout & navigasi
│       ├── pages/
│       │   ├── Share.jsx      # halaman utama + judul tersimpan bersama
│       │   ├── FindGroups.jsx # cari grup: filter kategori & lokasi
│       │   ├── Groups.jsx     # grup Facebook + impor CSV/Excel
│       │   ├── Templates.jsx
│       │   ├── History.jsx
│       │   └── Settings.jsx
│       ├── components/        # UI kit, ikon, error boundary
│       └── lib/
│           ├── core.js        # ← logika murni: platform, caption, validasi, pembaca CSV
│           ├── store.js       # ← satu-satunya yang tahu data disimpan di mana
│           ├── api.js         # aturan main aplikasi + helper clipboard
│           └── import-file.js # baca berkas CSV/Excel, unduh CSV
└── tests/                     # uji logika, E2E browser, & platform asli
```

Pembagian tanggung jawabnya:

- **`core.js`** — bebas dari browser, penyimpanan, dan jaringan. Bisa diuji langsung dari Node.
- **`store.js`** — satu-satunya berkas yang tahu data ada di Supabase atau di localStorage. Menyediakan operasi baris yang sama untuk keduanya.
- **`api.js`** — seluruh aturan main (validasi, anti-duplikat, warisan template default) tinggal di sini, sekali saja, dipakai untuk kedua tempat penyimpanan.

---

## Impor grup dari CSV atau Excel

Menu **Grup Facebook** → tombol **Impor CSV / Excel**. Berkasnya cukup punya tiga kolom:

| nama grup | kategori | link |
|---|---|---|
| Jual Beli Jakarta | Jual Beli | https://www.facebook.com/groups/jualbelijakarta |
| Komunitas Fashion Bandung | Fashion | https://www.facebook.com/groups/fashionbandung |
| Info Loker Surabaya | Lowongan Kerja | https://www.facebook.com/share/g/1A2b3C4d5E |

Yang sudah diperhitungkan supaya berkas dari dunia nyata tetap terbaca:

- **Urutan kolom bebas** selama judulnya benar. `link` boleh di kolom pertama.
- Judul kolom yang dikenali: `nama grup`/`nama`/`grup`/`name`, `kategori`/`category`/`jenis`, `link`/`url`/`tautan`/`alamat`.
- **Tanpa baris judul** pun bisa — urutannya dianggap nama, kategori, link.
- **Titik koma** sebagai pemisah ikut terbaca — itu yang dipakai Excel berbahasa Indonesia.
- **BOM** dari Excel dibuang, jadi judul kolom pertama tetap cocok.
- Koma di dalam sel bertanda kutip tidak memecah kolom.
- **Kategori boleh kosong** → masuk kategori Umum.
- Baris tanpa link dilewati dan dilaporkan nomornya, sisanya tetap diimpor.
- Grup yang linknya sudah terdaftar dilewati — tidak digandakan.

Isi berkas **ditampilkan dulu** sebelum benar-benar disimpan, jadi salah kolom ketahuan sebelum data masuk. Tombol **Unduh Berkas Contoh** menyiapkan CSV yang formatnya sudah benar, dan **Unduh CSV** mengambil daftar yang ada sekarang.

Format `.xls` lama (biner, sebelum Excel 2007) tidak didukung — simpan ulang sebagai `.xlsx` atau `.csv`.

---

## Dua bentuk link grup Facebook

Facebook memberi bentuk link berbeda tergantung dari mana Anda menyalinnya. **Keduanya diterima:**

| Dari | Bentuk | Contoh |
|---|---|---|
| Address bar browser | alamat asli | `facebook.com/groups/namagrup` |
| Tombol Bagikan di aplikasi HP | link pendek | `facebook.com/share/g/1A2b3C4d5E` |

Link pendek tidak memuat `/groups/` dan tidak bisa diterjemahkan tanpa memanggil Facebook — tapi tetap mengarah ke grup yang benar saat dibuka, dan hanya itu yang dibutuhkan aplikasi ini.

Yang **ditolak** beserta alasannya: `/share/p/` (postingan), `/share/v/` (video), `/share/r/` (reel) — itu menunjuk ke satu konten, bukan ke grupnya.

---

## Cara menu "Cari Grup" bekerja

Facebook tidak mengizinkan aplikasi luar membaca hasil pencariannya, dan halaman hasil butuh sesi login pengguna. Jadi yang dilakukan menu ini bukan menembak API, melainkan **merakit kata kunci lalu membuka halaman pencarian grup milik Facebook sendiri** — persis seperti pengguna mengetik di kolom cari, hanya saja kata kuncinya sudah disusun dari filter yang dipilih.

```
kategori "Gaming" + lokasi "Bandung" + kata kunci "mobile legends"
        ↓
"gaming mobile legends Bandung"
        ↓
https://www.facebook.com/search/groups/?q=gaming%20mobile%20legends%20Bandung
```

| Hal | Kenyataannya |
|---|---|
| Filter kategori | 20 kategori siap pakai, tiap kategori memetakan ke kata kunci yang biasa dipakai orang Indonesia (mis. *Elektronik & HP* → `jual beli hp elektronik`) |
| Filter lokasi | **Disisipkan sebagai kata kunci**, bukan filter resmi Facebook. Filter lokasi bawaan Facebook tidak bisa disetel lewat URL — parameternya tidak didokumentasikan dan berubah-ubah. Menyisipkan nama kota justru cara yang dipakai orang sehari-hari: *"jual beli bandung"* |
| Pilihan lokasi | **Seluruh Indonesia** (untuk grup nasional), 12 kota populer sebagai tombol cepat, dan saran ketik berisi kota besar + **38 provinsi** + nama pulau |
| "Seluruh Indonesia" vs lokasi kosong | Beda. **Seluruh Indonesia** menyaring grup yang menyebut *Indonesia* di namanya (mis. *Jual Beli Mobil Indonesia*). **Lokasi kosong** berarti tanpa batasan wilayah sama sekali — hasilnya paling luas |
| Variasi kata kunci | Grup yang sama sering dinamai berbeda: *Jual Beli Bandung*, *Komunitas Jual Beli Bandung*, *Info Jual Beli Bandung*. Disediakan variasi berawalan `grup` / `komunitas` / `info` supaya hasilnya tidak sempit |
| Hasil pencarian | Muncul di Facebook, bukan di aplikasi ini. Grup yang cocok disalin linknya lalu disimpan lewat kolom di langkah 4 — langsung masuk ke kategori yang sedang dipilih |
| Login | Harus sudah login Facebook di browser yang sama, kalau tidak halaman hasil akan meminta login |

---

## Isian otomatis pada pesan

Tulis pesan Anda sebebasnya. Kalau ingin ada bagian yang terisi sendiri, selipkan kata berikut — semuanya Bahasa Indonesia, tanpa sintaks aneh:

| Ditulis | Terisi jadi |
|---|---|
| `[Judul]` | judul yang Anda ketik di halaman Bagikan |
| `[Deskripsi]` | keterangan tambahan |
| `[Link]` | link live Anda |
| `[Brand]` | nama brand dari Pengaturan |
| `[Tanggal]` / `[Jam]` | tanggal & jam saat dibagikan |

Tidak wajib dipakai. **Link live selalu ikut terkirim** walau Anda tidak menuliskan `[Link]` sama sekali — kalau tidak ditemukan di dalam pesan, sistem menambahkannya di akhir.

Kurung siku lain dibiarkan apa adanya, jadi menulis `Harga [murah] banget` tetap aman. Format lama `{{title}}` juga masih dikenali supaya data yang sudah ada tidak rusak.

---

## Catatan teknis

- **WhatsApp memakai `api.whatsapp.com/send`, bukan `wa.me`.** Ini penting dan sudah
  diverifikasi langsung ke server WhatsApp: `wa.me` menjawab dengan redirect 302, dan
  di proses redirect itu server merusak setiap karakter non-ASCII — 🔴 dan 👉 berubah
  jadi `�`. `api.whatsapp.com/send` adalah endpoint resmi yang sama (tujuan akhir
  redirect wa.me) tanpa kerusakan tersebut. Jangan dikembalikan ke `wa.me`; ada uji
  regresi yang akan gagal bila itu terjadi.
- **Urutan salin lalu buka itu disengaja.** Caption disalin secara *sinkron* (`document.execCommand`) sebelum tab baru dibuka, karena Clipboard API yang async bisa ditolak browser begitu fokus berpindah ke tab baru.
- **Tata letak daftar menyusun ulang di layar sempit.** Tombol aksi pada kartu daftar turun ke barisnya sendiri di bawah 640px, karena berdampingan dengan nama + badge membuatnya bertumpuk. Ada uji otomatis yang mendeteksi teks bertumpuk dengan tombol.
- **Sasaran sentuh minimal 36px.** Ada uji otomatis yang menyisir setiap tombol dan tautan di lebar 390px dan gagal bila ada yang lebih kecil — tanpa itu, tombol `sm` hanya setinggi 30px dan sulit ditekan di HP.
- Aplikasi **belum punya sistem login**. Jangan diekspos ke internet tanpa autentikasi lebih dulu.

---

## Konfigurasi

Dua variabel lingkungan, keduanya untuk Supabase:

| Variabel | Isi |
|---|---|
| `VITE_SUPABASE_URL` | Project URL, mis. `https://xxxxxxxxxxxx.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Kunci **anon public** — bukan `service_role` |

Diisi di `web/.env` saat mengembangkan, dan di **Vercel → Settings → Environment Variables** untuk yang sudah online. Contoh pengisiannya ada di `web/.env.example`.

Dikosongkan pun aplikasi tetap berjalan — data hanya berhenti di browser masing-masing, dan aplikasi memberi tahu hal itu di setiap halaman.
