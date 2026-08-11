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

## Tanpa server, tanpa database

Aplikasi ini tidak punya backend sama sekali. Seluruh data — template, grup Facebook, riwayat, pengaturan — tersimpan di **localStorage browser Anda**, seperti aplikasi catatan luring.

Konsekuensinya, dan ini disengaja:

| | |
|---|---|
| ✅ | Gratis di hosting statis mana pun, buka seketika, tidak ada server yang bisa mati |
| ✅ | Data Anda tidak pernah meninggalkan perangkat — tidak ada yang bisa kami lihat |
| ⚠️ | Data melekat per-perangkat & per-browser. Daftar grup di laptop tidak muncul di HP |
| ⚠️ | Membersihkan data situs di browser akan menghapusnya |

Untuk memindahkan data antar perangkat, pakai tombol **Salin Daftar Grup** dan **Impor Daftar** di menu Grup Facebook.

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
| **Grup Facebook** | Daftar grup (nama, kategori bisnis, link) + panduan cara mendapatkan link. Bisa filter per kategori, salin/impor daftar antar perangkat |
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
npm test               # 89 uji logika inti (murni, tanpa browser)
npm run build
npm run test:e2e       # 96 uji antarmuka di browser sungguhan (butuh Chrome)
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
├── web/src/
│   ├── App.jsx                # layout & navigasi
│   ├── pages/
│   │   ├── Share.jsx          # halaman utama
│   │   ├── FindGroups.jsx     # cari grup: filter kategori & lokasi
│   │   ├── Groups.jsx         # grup Facebook
│   │   ├── Templates.jsx
│   │   ├── History.jsx
│   │   └── Settings.jsx
│   ├── components/            # UI kit, ikon, error boundary
│   └── lib/
│       ├── core.js            # ← logika murni: platform, caption, validasi
│       └── api.js             # penyimpanan localStorage + helper clipboard
└── tests/                     # uji logika, E2E browser, & platform asli
```

`core.js` sengaja bebas dari browser & penyimpanan supaya bisa diuji langsung dari Node.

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

Tidak ada variabel lingkungan yang perlu diatur — aplikasi ini statis sepenuhnya.
