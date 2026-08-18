-- ============================================================
--  Share Hub — skema penyimpanan bersama (Supabase / Postgres)
-- ============================================================
--  Jalankan sekali di Supabase: menu SQL Editor → tempel semua
--  isi berkas ini → Run.
--
--  Aman dijalankan ulang: semua perintah memakai IF NOT EXISTS,
--  jadi menjalankannya dua kali tidak merusak data yang sudah ada.
--
--  CATATAN AKSES: sesuai permintaan, data ini TERBUKA — siapa pun
--  yang membuka website bisa membaca, menambah, mengubah, dan
--  menghapus. Tidak ada login. Kalau suatu saat ingin dikunci,
--  ganti policy "sharehub_publik" di bagian bawah berkas ini.
-- ============================================================

/* ------------------------------- grup ---------------------------------- */

create table if not exists public.groups (
  id          bigint generated always as identity primary key,
  name        text not null,
  category    text not null default 'Umum',
  url         text not null unique,      -- unique: grup yang sama tidak digandakan
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists groups_category_idx on public.groups (category);

/* ----------------------- judul & deskripsi siap pakai ------------------- */
--  Ditambahkan satu orang, langsung bisa dipakai semua orang di
--  perangkat mana pun — inti dari permintaan "tidak perlu nambahin
--  tiap orang".

create table if not exists public.presets (
  id          bigint generated always as identity primary key,
  title       text not null,
  description text not null default '',
  link        text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Database yang dibuat sebelum kolom link ada ikut mendapatkannya.
alter table public.presets add column if not exists link text not null default '';

-- Judul yang sama persis tidak perlu disimpan dua kali.
create unique index if not exists presets_title_key on public.presets (lower(title));

/* ------------------------------ template ------------------------------- */

create table if not exists public.templates (
  id          bigint generated always as identity primary key,
  platform    text not null,
  name        text not null,
  body        text not null,
  is_default  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists templates_platform_idx on public.templates (platform);

/* ------------------------------- riwayat -------------------------------- */

create table if not exists public.shares (
  id          bigint generated always as identity primary key,
  title       text not null default '',
  description text not null default '',
  link        text not null,
  caption     text not null default '',
  platforms   jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists shares_created_idx on public.shares (created_at desc);

/* -------------------------- pencarian tersimpan ------------------------- */

create table if not exists public.searches (
  id             bigint generated always as identity primary key,
  query          text not null unique,
  category       text not null default '',
  category_label text not null default '',
  location       text not null default '',
  keyword        text not null default '',
  created_at     timestamptz not null default now()
);

/* ------------------------------ pengaturan ------------------------------ */
--  Satu baris per pengaturan, dipakai bersama. Tema TIDAK disimpan di
--  sini — tema tetap ikut selera masing-masing perangkat.

create table if not exists public.settings (
  key        text primary key,
  value      text not null default '',
  updated_at timestamptz not null default now()
);

/* ------------------------------ isi awal -------------------------------- */
--  Template bawaan hanya dimasukkan kalau tabelnya masih benar-benar
--  kosong, supaya tidak menimpa template yang sudah Anda ubah.

insert into public.templates (platform, name, body, is_default)
select * from (values
  ('all',       'Pengumuman Umum',     E'🔴 LIVE SEKARANG!\n\n[Judul]\n\n[Deskripsi]\n\nTonton di sini 👉 [Link]', true),
  ('whatsapp',  'WhatsApp — Singkat',  E'🔴 *LIVE SEKARANG*\n\n*[Judul]*\n\n[Deskripsi]\n\nGabung sekarang 👉 [Link]', true),
  ('facebook',  'Facebook — Post',     E'🔴 LIVE SEKARANG: [Judul]\n\n[Deskripsi]\n\nTonton: [Link]', true),
  ('instagram', 'Instagram — Caption', E'🔴 Kita LIVE! [Judul]\n\n[Deskripsi]\n\nLink ada di bio 👆\n[Link]\n\n#live #streaming', true),
  ('tiktok',    'TikTok — Caption',    E'🔴 LIVE! [Judul]\n\n[Link]\n\n#live #fyp #foryou', true)
) as seed(platform, name, body, is_default)
where not exists (select 1 from public.templates);

/* ------------------------------- akses ---------------------------------- */
--  RLS tetap dinyalakan (wajib di Supabase), lalu dibuka lewat policy.
--  Menyalakan RLS tanpa policy = semua ditolak, jadi policy di bawah
--  inilah yang membuat aplikasi bisa membaca & menulis.

alter table public.groups    enable row level security;
alter table public.presets   enable row level security;
alter table public.templates enable row level security;
alter table public.shares    enable row level security;
alter table public.searches  enable row level security;
alter table public.settings  enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['groups', 'presets', 'templates', 'shares', 'searches', 'settings'] loop
    -- Dibuat ulang tiap kali supaya perubahan aturan langsung berlaku.
    execute format('drop policy if exists sharehub_publik on public.%I', t);
    execute format(
      'create policy sharehub_publik on public.%I for all to anon, authenticated using (true) with check (true)',
      t
    );
  end loop;
end $$;

/* --------------------------- perubahan langsung -------------------------- */
--  Supaya daftar di layar orang lain ikut ter-update tanpa perlu
--  menekan tombol muat ulang.

--  Tiap tabel ditangani sendiri-sendiri. Kalau semuanya dijadikan satu blok,
--  satu tabel yang KEBETULAN sudah terdaftar akan menggagalkan blok itu dan
--  tabel-tabel sesudahnya tidak pernah ikut didaftarkan — pembaruan langsung
--  lalu mati diam-diam untuk sebagian halaman.

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    return;
  end if;

  foreach t in array array['groups', 'presets', 'templates', 'shares', 'settings'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      begin
        execute format('alter publication supabase_realtime add table public.%I', t);
      exception
        when others then
          raise notice 'Tabel % tidak bisa ikut pembaruan langsung: %', t, sqlerrm;
      end;
    end if;
  end loop;
end $$;
