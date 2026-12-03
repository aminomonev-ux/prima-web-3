// lib/akses/aturan-menu.ts — penyelesai izin per menu GENERIK (Pusat Kendali W3, §13.1 no. 4).
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §13.1.
//
// BERKAS DAUN & MURNI — tidak mengimpor apa pun, supaya `peran.ts` modul (yang dipakai layar) cukup berisi DATA
// lalu memanggil `buatAturanMenu`. BLUD/PK/BBA masih memakai penyelesai sendiri: pindahnya harus dibuktikan dengan
// pembanding keluaran lama vs baru untuk semua peran × menu (§13.1 no. 4), dan itu pekerjaan tersendiri.
//
// Urutan menilai (sama dengan BBA/PK, supaya admin tidak perlu mempelajari aturan kedua):
//   1. bawaan = tabel peran (`khusus[menu]` ?? `bawaan`), peran tak terdaftar = `bawaanTakTerdaftar`;
//      menu `tertutupKecuali` → TIDAK untuk peran di luar daftarnya;
//   2. penimpa Admin Panel (orang > peran) menggantikan bawaan;
//   3. SESUDAH penimpa: menu baca saja tidak pernah EDIT, menu selalu terbuka tidak pernah TIDAK, menu
//      `hanyaUntukPeran` selalu TIDAK di luar daftarnya (langkah alur Usulan: izin menu hanya MEMPERSEMPIT).
// Lantai `editHanyaPeran` TIDAK dinilai di `izinMenu` (pola PK `LANTAI_EDIT`): ia menjawab "siapa boleh menyentuh
// datanya", bukan "izin apa yang diberikan". `bolehEdit` — yang dipakai route & tombol — memperhitungkannya.

export type Izin = 'EDIT' | 'LIHAT' | 'TIDAK'

export interface AturanPeran<M extends string> {
  bawaan: Izin
  khusus?: Partial<Record<M, Izin>>
}

export interface TugasMenu<M extends string> { nama: string; keterangan: string; edit: readonly M[] }

export interface AturanModul<M extends string> {
  menus: readonly M[]
  label: Readonly<Record<M, string>>
  tabel: Readonly<Record<string, AturanPeran<M>>>
  /** Peran ber-grant `app_access` yang tidak ada di tabel. */
  bawaanTakTerdaftar: Izin
  /** Tanpa jalur tulis — EDIT tidak berarti apa-apa. */
  bacaSaja?: readonly M[]
  /** Pintu modul: ditutup = orang dilempar keluar dari halaman depannya sendiri. */
  selaluTerbuka?: readonly M[]
  /** Bawaan TIDAK untuk peran di luar daftar (pola Master Pejabat PK). Penimpa tetap boleh membukanya. */
  tertutupKecuali?: Partial<Record<M, readonly string[]>>
  /**
   * Menu hanya ada bagi peran ini: di luar daftar selalu TIDAK, penimpa diabaikan. Untuk langkah alur yang
   * route-nya memang menolak peran lain — menawarkan Lihat/Ubah di matriks sama saja berbohong ke admin.
   */
  hanyaUntukPeran?: Partial<Record<M, readonly string[]>>
  /** Lantai: EDIT hanya berlaku bagi peran ini, tidak bisa ditembus matriks Admin Panel. */
  editHanyaPeran?: Partial<Record<M, readonly string[]>>
  /** Pusat Kendali W8 — paket izin per orang. Menu yang tidak disebut = Lihat. */
  tugas: readonly TugasMenu<M>[]
}

export interface PenyelesaiMenu<M extends string> {
  aturan: AturanModul<M>
  isMenu(v: unknown): v is M
  izinMenu(role: string, menu: M, penimpa?: Izin | null): Izin
  /** Memperhitungkan lantai `editHanyaPeran` — dipakai pagar route DAN tombol layar. */
  bolehEdit(role: string, menu: M, penimpa?: Izin | null): boolean
  bolehBuka(role: string, menu: M, penimpa?: Izin | null): boolean
  /** Izin seluruh menu menurut kode saja (tanpa DB). */
  petaBawaan(role: string): Record<M, Izin>
  /** Izin seluruh menu dari peta penimpa berkunci MENU modul (bukan kunci registry). */
  petaDari(role: string, penimpa: (menu: M) => Izin | null): Record<M, Izin>
}

export function buatAturanMenu<M extends string>(a: AturanModul<M>): PenyelesaiMenu<M> {
  const daftar = a.menus as readonly string[]
  const bacaSaja = new Set<string>(a.bacaSaja ?? [])
  const selalu = new Set<string>(a.selaluTerbuka ?? [])

  function izinMenu(role: string, menu: M, penimpa?: Izin | null): Izin {
    const hanya = a.hanyaUntukPeran?.[menu]
    if (hanya && !hanya.includes(role)) return 'TIDAK'
    const baris = a.tabel[role]
    let bawaan: Izin = baris ? (baris.khusus?.[menu] ?? baris.bawaan) : a.bawaanTakTerdaftar
    const tertutup = a.tertutupKecuali?.[menu]
    if (tertutup && !tertutup.includes(role)) bawaan = 'TIDAK'
    const izin = penimpa ?? bawaan
    if (izin === 'EDIT' && bacaSaja.has(menu)) return 'LIHAT'
    if (izin === 'TIDAK' && selalu.has(menu)) return 'LIHAT'
    return izin
  }

  function bolehEdit(role: string, menu: M, penimpa?: Izin | null): boolean {
    const lantai = a.editHanyaPeran?.[menu]
    if (lantai && !lantai.includes(role)) return false
    return izinMenu(role, menu, penimpa) === 'EDIT'
  }

  function petaDari(role: string, penimpa: (menu: M) => Izin | null): Record<M, Izin> {
    const peta = {} as Record<M, Izin>
    for (const m of a.menus) peta[m] = izinMenu(role, m, penimpa(m))
    return peta
  }

  return {
    aturan: a,
    isMenu: (v: unknown): v is M => typeof v === 'string' && daftar.includes(v),
    izinMenu,
    bolehEdit,
    bolehBuka: (role, menu, penimpa) => izinMenu(role, menu, penimpa) !== 'TIDAK',
    petaBawaan: (role) => petaDari(role, () => null),
    petaDari,
  }
}
