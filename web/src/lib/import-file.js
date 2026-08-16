/**
 * ============================================================
 *  MEMBACA BERKAS CSV / EXCEL
 * ============================================================
 *  Menerima berkas apa adanya dari tombol pilih berkas, lalu
 *  mengubahnya menjadi daftar grup siap impor.
 *
 *  Pembaca Excel (read-excel-file) sengaja dimuat hanya ketika
 *  berkas .xlsx benar-benar dipilih. Pustaka itu lumayan besar,
 *  dan mayoritas orang mengimpor CSV — tidak adil membebani
 *  semua orang dengan unduhan yang tidak mereka pakai.
 */
import { mapGroupRows, parseCsv, sampleGroupCsv } from './core.js';

/** Nama berkas yang kita mengerti. */
const EXT = /\.(csv|txt|xlsx|xlsm)$/i;

export function isSupportedFile(file) {
  return !!file && EXT.test(file.name || '');
}

/**
 * Baca satu berkas menjadi { ok, groups, problems } atau { ok:false, error }.
 * Semua pesan galat sudah berbentuk kalimat yang bisa langsung ditampilkan.
 */
export async function readGroupFile(file) {
  if (!file) return { ok: false, error: 'Belum ada berkas yang dipilih' };

  const name = String(file.name || '');
  if (!EXT.test(name)) {
    return {
      ok: false,
      error: `Jenis berkas "${name.split('.').pop() || name}" tidak didukung. Pakai berkas .csv atau .xlsx (Excel).`,
    };
  }
  if (file.size > 5 * 1024 * 1024) {
    return { ok: false, error: 'Berkas terlalu besar (maksimal 5 MB). Pecah jadi beberapa berkas.' };
  }

  // Format .xls lama (biner, sebelum 2007) tidak sama dengan .xlsx dan tidak terbaca.
  if (/\.xls$/i.test(name)) {
    return { ok: false, error: 'Berkas .xls format lama tidak didukung. Buka di Excel lalu Simpan Sebagai .xlsx atau .csv.' };
  }

  let rows;
  try {
    if (/\.(xlsx|xlsm)$/i.test(name)) {
      // Subpath "/browser" — paket ini tidak punya entri utama, tiap lingkungan
      // (browser/node/web-worker) diimpor dari jalurnya masing-masing.
      const { default: readXlsxFile } = await import('read-excel-file/browser');
      rows = await readXlsxFile(file);
    } else {
      rows = parseCsv(await file.text());
    }
  } catch (err) {
    return { ok: false, error: `Berkas tidak bisa dibaca: ${err?.message || 'formatnya rusak'}` };
  }

  return mapGroupRows(rows);
}

/**
 * Simpan teks sebagai berkas unduhan.
 * BOM di depan wajib — tanpa itu Excel membaca huruf beraksen jadi berantakan.
 */
function downloadText(text, filename) {
  const blob = new Blob([`﻿${text}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Unduh berkas contoh supaya pengguna tahu persis bentuk kolomnya. */
export function downloadSampleCsv(filename = 'contoh-grup-facebook.csv') {
  downloadText(sampleGroupCsv(), filename);
}

/** Unduh daftar grup yang ada sekarang sebagai CSV — bisa dibuka di Excel. */
export function downloadGroupsCsv(groups, filename = 'daftar-grup-facebook.csv') {
  const escape = (v) => {
    const s = String(v ?? '');
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = ['nama grup,kategori,link', ...groups.map((g) => [g.name, g.category, g.url].map(escape).join(','))];
  downloadText(lines.join('\n'), filename);
}
