# Migrasi Share Hub ke Neon Free

Status: kode siap; database cloud, data lama, dan deployment belum dialihkan.

## Aktivasi

1. Buat proyek **Free** bernama `share-hub` di Neon, pilih Singapore jika tersedia. Tidak perlu mengaktifkan layanan Auth/Data API.
2. Jalankan `neon/schema.sql` di SQL Editor pada database baru. Untuk database yang sudah berisi data, uji dahulu pada branch pengembangan.
3. Di Vercel proyek `share-platform`, simpan connection string pooled Neon sebagai **DATABASE_URL**, hanya di environment server. Jangan memakai awalan `VITE_` untuk connection string.
4. Set **VITE_STORAGE_PROVIDER=neon** untuk environment deployment yang sama. Build ulang/deploy. Konfigurasi Supabase lama tidak dipakai ketika pilihan ini aktif.
5. Uji tambah, ubah, hapus grup/judul, template, pengaturan, dan riwayat di preview sebelum mengalihkan produksi.

API berada di `/api/store`; frontend memanggil endpoint pada origin yang sama. Vercel Function menggunakan `pg` dan pool yang dikelola `@vercel/functions`. Endpoint mempertahankan perilaku data publik tanpa login dari versi lama. Query dibatasi ke tabel aplikasi dan nilai dikirim melalui parameter SQL.

Pembaruan dari perangkat lain muncul saat tab kembali aktif atau halaman dimuat ulang. Tidak ada polling saat idle, supaya database dapat scale-to-zero. Ini menggantikan subscription Supabase Realtime.

## Data lama

Jangan hapus proyek Supabase sebelum cadangan diperiksa. Jalankan `npm run backup:supabase` saat akses Supabase kembali tersedia. Script membaca enam tabel dengan pagination, tidak mengubah sumber, dan hanya menulis JSON setelah seluruh pembacaan berhasil. Berhenti melakukan perubahan selama ekspor agar isinya konsisten; ekspor REST bukan snapshot transaksional.

Cadangan berada di `backups/` (diabaikan Git). Gunakan menu pemulihan cadangan pada Share Hub untuk database tujuan baru/kosong; pemulihan aplikasi mengganti isi tabel dan membuat ID baru. Periksa jumlah baris serta data setelah pemulihan. Bila pemulihan gagal atau terputus, simpan cadangan dan ulangi hanya pada database tujuan yang memang boleh diganti. Jangan arahkan pemulihan ke data produksi lain.

Jika Supabase tetap tidak bisa diakses, gunakan cadangan JSON yang pernah diunduh. Perpindahan penyedia tidak memulihkan data yang belum berhasil diekspor.

## Lokal dan pengujian

- `npm test`: logika aplikasi.
- `npm run test:neon`: schema dan CRUD memakai PostgreSQL WASM (PGlite), penolakan input SQL berbahaya, serta respons konfigurasi server yang belum siap.
- `VITE_STORAGE_PROVIDER=neon npm --prefix web run build`: build mode Neon.
- Untuk menjalankan API lokal, gunakan `vercel dev` dengan environment Neon yang sesuai. `npm run dev` saja hanya menyalakan frontend.

Mode Neon yang gagal terhubung tidak beralih diam-diam ke penyimpanan lokal. Kosongkan `VITE_STORAGE_PROVIDER` lalu build ulang hanya jika ingin kembali ke konfigurasi Supabase/lokal sebelumnya. Rollback kode tidak menyalin perubahan data Neon ke Supabase.

Free tetap memiliki batas compute, storage, dan transfer. Pantau pemakaian di dashboard Neon; jangan mengaktifkan paket berbayar untuk migrasi ini.
