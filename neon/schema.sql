-- Share Hub: Neon/PostgreSQL. Run once in Neon SQL Editor.
BEGIN;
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


COMMIT;
