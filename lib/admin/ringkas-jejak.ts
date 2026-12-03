// lib/admin/ringkas-jejak.ts — jejak hapus permanen diringkas per modul (dialog Pusat Akses).
// MURNI & aman-klien. Daftar tabelnya tetap dihitung server dari `information_schema`
// (`hitungJejakOrang`); di sini hanya cara MENAMPILKANNYA: 20 baris `tabel.kolom` berubah jadi
// satu baris per modul, sebab yang perlu diputuskan orang "modul mana yang kehilangan
// penulisnya", bukan nama kolomnya.

export interface BarisJejak { tabel: string; kolom: string; jumlah: number }

const MODUL_TABEL: [awalan: string, modul: string][] = [
  ['bba_', 'Buku Besar Aset'], ['buku_besar_aset', 'Buku Besar Aset'],
  ['blud_', 'BLUD'], ['dpa_blud', 'BLUD'], ['pergeseran_', 'BLUD'], ['rekap_pk', 'BLUD'],
  ['kode_besar', 'BLUD'], ['master_akun', 'BLUD'], ['penanggung_jawab', 'BLUD'],
  ['kinerja_', 'E-Anggaran'],
  ['rencana_aksi', 'Rencana Aksi'], ['renaksi_', 'Rencana Aksi'],
  ['iki_', 'IKI'], ['lkjip_', 'LKJIP'], ['pk_', 'Perjanjian Kinerja'], ['usulan_', 'Usulan'],
  ['rima_', 'RIMA'], ['notifikasi', 'Notifikasi'], ['notifications', 'Notifikasi'],
  ['uploaded_files', 'Berkas unggahan'], ['drive_', 'Drive'],
]

export function modulTabel(tabel: string): string {
  return MODUL_TABEL.find(([awalan]) => tabel.startsWith(awalan))?.[1] ?? 'lainnya'
}

/** Jumlah per modul, terbesar dulu; "lainnya" selalu paling akhir. */
export function ringkasPerModul(baris: BarisJejak[]): { modul: string; jumlah: number }[] {
  const peta = new Map<string, number>()
  for (const b of baris) peta.set(modulTabel(b.tabel), (peta.get(modulTabel(b.tabel)) ?? 0) + b.jumlah)
  return [...peta].map(([modul, jumlah]) => ({ modul, jumlah }))
    .sort((a, b) => (a.modul === 'lainnya' ? 1 : 0) - (b.modul === 'lainnya' ? 1 : 0) || b.jumlah - a.jumlah)
}

/** "BLUD 188 · Rencana Aksi 141 · E-Anggaran 133" (angka bertitik ribuan). */
export function teksPerModul(baris: BarisJejak[]): string {
  return ringkasPerModul(baris).map((r) => `${r.modul} ${r.jumlah.toLocaleString('id-ID')}`).join(' · ')
}
