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
npm run setup     # install semua dependency
npm run dev       # backend (:4000) + frontend (:5173)
```

Buka **http://localhost:5173**

Mode produksi (satu port untuk semuanya):

```bash
npm run build && npm start   # buka http://localhost:4000
```

**Prasyarat:** Node.js 22+ saja. Database memakai `node:sqlite` bawaan — tidak ada compile native, tidak butuh ffmpeg, tidak butuh apa pun lagi.

---

## Menu

| Menu | Isi |
|---|---|
| **Bagikan** | Halaman utama: tempel link, susun caption, **satu tombol** yang menyusuri semua tujuan, penanda mana yang sudah dibagikan |
| **Grup Facebook** | Daftar grup (nama, kategori bisnis, link). Bisa filter per kategori, salin/impor daftar antar perangkat |
| **Template Pesan** | Format caption per platform, dengan variabel `{{title}}` `{{description}}` `{{link}}` `{{brand}}` `{{date}}` `{{time}}` |
| **Riwayat** | Catatan link apa saja yang pernah dibagikan dan ke platform mana |
| **Pengaturan** | Nama brand, platform yang tercentang secara default, tema gelap/terang |

---

## Menambah platform baru

Semua perilaku platform ada di **satu file**: `server/src/services/share.js`.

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
npm test           # 119 uji fungsional API
npm run build
npm run test:e2e   # 90 uji antarmuka di browser sungguhan (butuh Chrome)
npm run test:platform  # 14 uji ke server WhatsApp/Facebook/Instagram/TikTok asli
```

`test:platform` membutuhkan aplikasi sedang berjalan dan koneksi internet. Ia membuka
URL berbagi ke server platform sungguhan lalu memeriksa apakah link & caption diterima
dengan benar. **Tidak mengirim apa pun** — berhenti tepat sebelum tombol Kirim.

Uji E2E benar-benar membuka Chrome dan menekan setiap tombol. `window.open` dan clipboard **diintersep** sehingga bisa diverifikasi bahwa URL WhatsApp/Facebook dan isi caption yang disalin sudah benar — tanpa benar-benar membuka aplikasi luar.

Keduanya memakai database sementara, jadi data Anda tidak tersentuh.

---

## Struktur

```
Share Hub/
├── server/src/
│   ├── index.js               # Express
│   ├── db.js                  # skema & seed (node:sqlite bawaan)
│   ├── routes/api.js          # seluruh endpoint REST
│   └── services/
│       ├── share.js           # ← katalog platform & pembangun link berbagi
│       ├── groups.js          # daftar grup Facebook + normalisasi link
│       ├── templates.js       # template caption
│       └── history.js         # riwayat berbagi
├── web/src/
│   ├── App.jsx                # layout & navigasi
│   ├── pages/
│   │   ├── Share.jsx          # halaman utama
│   │   ├── Groups.jsx         # grup Facebook
│   │   ├── Templates.jsx
│   │   ├── History.jsx
│   │   └── Settings.jsx
│   ├── components/            # UI kit, ikon, error boundary
│   └── lib/api.js             # klien REST + helper salin clipboard
└── tests/                     # uji API & uji E2E browser
```

---

## Catatan teknis

- **WhatsApp memakai `api.whatsapp.com/send`, bukan `wa.me`.** Ini penting dan sudah
  diverifikasi langsung ke server WhatsApp: `wa.me` menjawab dengan redirect 302, dan
  di proses redirect itu server merusak setiap karakter non-ASCII — 🔴 dan 👉 berubah
  jadi `�`. `api.whatsapp.com/send` adalah endpoint resmi yang sama (tujuan akhir
  redirect wa.me) tanpa kerusakan tersebut. Jangan dikembalikan ke `wa.me`; ada uji
  regresi yang akan gagal bila itu terjadi.
- **Urutan salin lalu buka itu disengaja.** Caption disalin secara *sinkron* (`document.execCommand`) sebelum tab baru dibuka, karena Clipboard API yang async bisa ditolak browser begitu fokus berpindah ke tab baru.
- Aplikasi **belum punya sistem login**. Jangan diekspos ke internet tanpa autentikasi lebih dulu.

---

## Variabel lingkungan

| Variabel | Bawaan | Keterangan |
|---|---|---|
| `PORT` | `4000` | Port HTTP/API |
| `SHARE_HUB_DB` | `server/data/sharehub.db` | Lokasi database |
