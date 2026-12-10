// scripts/test-pusat-kendali-tahap2.mts — regresi Pusat Kendali Tahap 2 (akses mudah diatur)
//
//   npx tsx --env-file=.env.local scripts/test-pusat-kendali-tahap2.mts
//
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.4 W2, W6–W9, §9 Tahap 2.
// Bagian D memakai MySQL sungguhan: dua akun uji RUMAH TANGGA (`uji.tk2.*`), dibersihkan di awal & akhir.
// Tanpa DB: GAGAL, bukan dilewati — simpan borongan & pasang-lagi justru soal transaksi.

import { readFileSync } from 'node:fs'
import { MENU_APPS, aplikasiMenu, type Izin } from '../lib/registry/menu-apps'
import { izinDariTugas, selisihBawaan, tugasYangCocok } from '../lib/admin/tugas-menu'
import { izinBerikutnya, khususUntukDisimpan, menuDijabarkan, modulBerbeda, pasangTugas, pilihanSah, ringkasIzin } from '../lib/admin/tabel-orang-menu'
import { uraikanMenuKhusus } from '../lib/admin/tinjauan-baris'
import { BoronganBodySchema } from '../lib/data/menu-access-schemas'

let lulus = 0
const gagal: string[] = []
function cek(nama: string, syarat: boolean) { if (syarat) lulus++; else gagal.push(nama) }
const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
const kode = (p: string) => baca(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '')
const urutkan = (v: unknown): unknown => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([x], [y]) => x.localeCompare(y)).map(([k, w]) => [k, urutkan(w)])) : v
const sama = (a: unknown, b: unknown) => JSON.stringify(urutkan(a)) === JSON.stringify(urutkan(b))

// ── A. W8: tugas per modul ───────────────────────────────────────────────────
/** Menu yang sengaja tidak masuk tugas mana pun, dengan alasannya. Menu BARU di luar ini & tugas = A5 merah. */
const SENGAJA_TANPA_TUGAS: Record<string, string> = {
  'blud.pengaturan': 'pejabat penanda tangan: KEUANGAN lewat perannya, bendahara tidak menetapkan PPK (pemisahan tugas)',
  'usulan_aset.bidang': 'Review Bidang hanya ada bagi peran Bidang (hanyaUntukPeran) dan bawaannya sudah Ubah — tidak ada tugas Bidang di draf yang disetujui pemilik 3 Des',
  'usulan_aset.kelola_user': 'ubah peran: khusus SA/ADMIN (/api/admin/users), di luar paket tugas seperti Pengaturan modul lain',
  'lkjip.hapus': 'menghapus dokumen (termasuk FINAL) sengaja di luar semua tugas — draf disetujui pemilik 3 Des: tugas penyusun tidak menghapus; bawaannya tetap Ubah',
}
for (const app of MENU_APPS) {
  const kunci = new Set(app.menus.map((m) => m.key))
  // Modul yang SEMUA menunya baca saja (Dashboard: menu = kartu) tidak punya apa pun untuk "ditugaskan".
  const semuaBaca = app.menus.every((m) => m.bacaSaja)
  cek(`A1 ${app.key}: punya tugas + Pemantau (atau semua menu baca saja tanpa tugas)`, semuaBaca
    ? app.tugas.length === 0
    : app.tugas.length >= 2 && app.tugas.some((t) => t.nama === 'Pemantau' && t.edit.length === 0))
  const asing = app.tugas.flatMap((t) => t.edit.filter((k) => !kunci.has(k)))
  cek(`A2 ${app.key}: kunci tugas ⊆ menu modul (asing: ${asing.join(', ') || '-'})`, asing.length === 0)
  const bacaSaja = app.tugas.flatMap((t) => t.edit.filter((k) => app.menus.find((m) => m.key === k)?.bacaSaja))
  cek(`A3 ${app.key}: tugas tidak memberi Ubah pada menu baca saja (${bacaSaja.join(', ') || '-'})`, bacaSaja.length === 0)
  const lantai = app.tugas.flatMap((t) => t.edit.filter((k) => app.menus.find((m) => m.key === k)?.editHanyaPeran))
  cek(`A4 ${app.key}: tugas tidak menyentuh menu berlantai peran (${lantai.join(', ') || '-'})`, lantai.length === 0)
  const tertimbang = new Set(app.tugas.flatMap((t) => t.edit))
  const terlupa = app.menus.filter((m) => !m.bacaSaja && !m.editHanyaPeran && !tertimbang.has(m.key) && !SENGAJA_TANPA_TUGAS[m.key]).map((m) => m.key)
  cek(`A5 ${app.key}: tiap menu yang bisa diubah ditimbang masuk tugas (terlupa: ${terlupa.join(', ') || '-'})`, terlupa.length === 0)
}
{
  const menus = [{ key: 'a' }, { key: 'b' }, { key: 'c' }]
  const iz = izinDariTugas({ nama: 'x', keterangan: '', edit: ['a'] }, menus, { a: 'LIHAT', b: 'EDIT', c: 'TIDAK' })
  cek('A6 izinDariTugas: edit → Ubah, lain → Lihat, bawaan Tutup tetap Tutup', sama(iz, { a: 'EDIT', b: 'LIHAT', c: 'TIDAK' }))
  cek('A7 selisihBawaan hanya yang berbeda', sama(selisihBawaan({ a: 'EDIT', b: 'LIHAT' }, { a: 'EDIT', b: 'EDIT' }), { b: 'LIHAT' }))
}

// ── B. Sel tabel & berkas orang (W6/W7) ──────────────────────────────────────
const BBA = 'buku_besar_aset'
const bba = aplikasiMenu(BBA)!
const RT = 'RUMAH TANGGA'
const bawaanRT: Record<string, Izin> = Object.fromEntries(bba.menus.map((m) => [m.key, m.key === `${BBA}.aset` || m.key === `${BBA}.master` ? 'EDIT' : 'LIHAT']))
{
  cek('B1 menu baca saja (Cetak BBA) tanpa pilihan Ubah', sama(pilihanSah(BBA, `${BBA}.cetak`, RT), ['LIHAT', 'TIDAK']))
  cek('B2 halaman depan (Rencana BBA) tidak bisa Ditutup', sama(pilihanSah(BBA, `${BBA}.rencana`, RT), ['EDIT', 'LIHAT']))
  cek('B3 Master Pejabat PK: Ubah tidak ditawarkan untuk PROGRAM (lantai PII)',
    !pilihanSah('perjanjian_kinerja', 'perjanjian_kinerja.pejabat', 'PROGRAM').includes('EDIT'))
  cek('B4 Master Pejabat PK: Ubah tetap ditawarkan untuk ADMIN', pilihanSah('perjanjian_kinerja', 'perjanjian_kinerja.pejabat', 'ADMIN').includes('EDIT'))
  cek('B5 siklus Ubah → Lihat → Tutup → Ubah', izinBerikutnya('EDIT', ['EDIT', 'LIHAT', 'TIDAK']) === 'LIHAT'
    && izinBerikutnya('TIDAK', ['EDIT', 'LIHAT', 'TIDAK']) === 'EDIT' && izinBerikutnya('LIHAT', ['EDIT', 'LIHAT']) === 'EDIT')

  const pengadaan = bba.tugas.find((t) => t.nama === 'Petugas Pengadaan')!
  const isi = pasangTugas(BBA, RT, pengadaan, bba.menus, bawaanRT)
  const khusus = khususUntukDisimpan(isi, bawaanRT)
  cek('B6 kasus pemilik: RUMAH TANGGA + Petugas Pengadaan → Pengadaan & Penawaran Ubah, Buku Aset & Master Lihat',
    sama(khusus, { [`${BBA}.aset`]: 'LIHAT', [`${BBA}.master`]: 'LIHAT', [`${BBA}.pengadaan`]: 'EDIT', [`${BBA}.penawaran`]: 'EDIT' }))
  const bukuAset = bba.tugas.find((t) => t.nama === 'Petugas Buku Aset')!
  cek('B7 Petugas Buku Aset pada RUMAH TANGGA = bawaannya → nol perkecualian tersimpan',
    Object.keys(khususUntukDisimpan(pasangTugas(BBA, RT, bukuAset, bba.menus, bawaanRT), bawaanRT)).length === 0)
  cek('B8 tugasYangCocok mengenali Petugas Pengadaan dari efektifnya', tugasYangCocok(isi, bba.tugas, bba.menus, bawaanRT) === 'Petugas Pengadaan')

  const pk = aplikasiMenu('perjanjian_kinerja')!
  const bawaanPkKabag: Record<string, Izin> = Object.fromEntries(pk.menus.map((m) => [m.key, /pejabat|unit_kerja/.test(m.key) ? 'TIDAK' : 'LIHAT']))
  const penyusun = pk.tugas.find((t) => t.nama === 'Penyusun PK')!
  const isiPk = pasangTugas('perjanjian_kinerja', 'ADMIN_KABAG', penyusun, pk.menus, bawaanPkKabag)
  cek('B9 tugas tidak membuka menu yang bawaannya Tutup (Master Pejabat PK tetap Tutup)', isiPk['perjanjian_kinerja.pejabat'] === 'TIDAK')
  // Pertahanan untuk tugas masa depan: nilai yang tidak sah untuk peran itu jatuh ke bawaan, bukan dijanjikan.
  const tugasNakal = { nama: 'x', keterangan: '', edit: ['perjanjian_kinerja.pejabat'] }
  cek('B11 tugas yang meminta Ubah Master Pejabat untuk PROGRAM tetap jatuh ke bawaan (Tutup)',
    pasangTugas('perjanjian_kinerja', 'PROGRAM', tugasNakal, pk.menus, bawaanPkKabag)['perjanjian_kinerja.pejabat'] === 'TIDAK')
  cek('B10 ringkasan menyebut yang bisa diubah & jumlah khusus',
    ringkasIzin(bba.menus, isi, khusus).startsWith('Ubah: Pengadaan, Penawaran') && ringkasIzin(bba.menus, isi, khusus).endsWith('4 khusus'))

  // Gabungan 7 Des — lipatan berkas orang & saringan "yang berbeda".
  const tiga = [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }, { key: 'c', label: 'C' }]
  cek('B12 ringkasan tanpa Ubah: "Lihat saja: n menu · semuanya ikut peran" (bukan "Tidak ada yang bisa diubah")',
    ringkasIzin(tiga, { a: 'LIHAT', b: 'LIHAT', c: 'LIHAT' }, {}) === 'Lihat saja: 3 menu · semuanya ikut peran')
  cek('B13 ringkasan: Lihat dihitung tanpa yang Tutup; semua Tutup tidak mengarang "Lihat saja: 0 menu"',
    ringkasIzin(tiga, { a: 'LIHAT', b: 'TIDAK', c: 'LIHAT' }, { b: 'TIDAK' }) === 'Lihat saja: 2 menu · Tutup: B · 1 khusus'
    && ringkasIzin(tiga, { a: 'TIDAK', b: 'TIDAK', c: 'TIDAK' }, {}) === 'Tutup: A, B, C · semuanya ikut peran')
  cek('B14 terlipat: hanya menu yang diatur khusus di LAYAR', sama(menuDijabarkan(tiga, { b: 'EDIT' }, {}, false).map((m) => m.key), ['b']))
  cek('B15 terlipat: yang khusus TERSIMPAN tetap tampil walau baru dikembalikan ke "Ikut peran" di layar',
    sama(menuDijabarkan(tiga, {}, { c: 'TIDAK' }, false).map((m) => m.key), ['c']))
  cek('B16 terlipat tanpa khusus = nol baris; dibuka = semua menu, urutan modul',
    menuDijabarkan(tiga, {}, {}, false).length === 0 && sama(menuDijabarkan(tiga, { c: 'EDIT' }, {}, true).map((m) => m.key), ['a', 'b', 'c']))
  const pintu = { kunci: 'x', bisaDicentang: true }
  cek('B17 berbeda: pintu diberikan per orang (di layar ATAU tersimpan)',
    modulBerbeda(pintu, ['x'], [], undefined, undefined) && modulBerbeda(pintu, [], ['x'], {}, {}) && !modulBerbeda(pintu, ['y'], ['y'], {}, {}))
  cek('B18 berbeda: menu khusus di layar atau tersimpan; pintu terbuka karena peran + centang tertinggal BUKAN perbedaan',
    modulBerbeda({ kunci: 'x', bisaDicentang: false }, [], [], { a: 'EDIT' }, {})
    && modulBerbeda({ kunci: 'x', bisaDicentang: false }, [], [], {}, { a: 'TIDAK' })
    && !modulBerbeda({ kunci: 'x', bisaDicentang: false }, ['x'], ['x'], {}, undefined))
}

// ── C. Kabel & pagar ─────────────────────────────────────────────────────────
{
  const route = kode('app/api/admin/menu-access/orang/route.ts')
  cek('C1 route borongan khusus SUPER_ADMIN', route.includes("session.role !== 'SUPER_ADMIN'") && route.includes('status: 403'))
  cek('C2 audit per orang ber-targetUserId', route.includes('targetUserId: t.userId'))
  const data = kode('lib/admin/izin-per-modul.ts')
  cek('C3 isi tulis lewat tulisIzinOrangTx (satu badan dengan berkas orang)', data.includes('await tulisIzinOrangTx(tx, conn, d.userId, appKey, d.izin, d.versi, olehUserId)'))
  const iUsers = data.indexOf('ORDER BY id FOR UPDATE'), iKunci = data.indexOf("await acquireBludLock(tx, 'menu_access', kunci)")
  cek('C4 urutan kunci: baris users dulu, baru kunci menu_access (= simpanBerkasOrang)', iUsers > 0 && iKunci > iUsers)
  cek('C5 peran berubah sejak layar dimuat → ditolak', data.includes('if (u.role !== d.roleAwal)'))
  cek('C6 lantai editHanyaPeran diperiksa server', data.includes('info?.editHanyaPeran && !info.editHanyaPeran.includes(u.role)'))
  const dobel = BoronganBodySchema.safeParse({ appKey: BBA, perubahan: [
    { userId: 5, roleAwal: RT, izin: {}, versi: '-' }, { userId: 5, roleAwal: RT, izin: {}, versi: '-' }] })
  cek('C7 skema menolak orang yang sama dua kali', !dobel.success)
  const asing = BoronganBodySchema.safeParse({ appKey: BBA, perubahan: [{ userId: 5, roleAwal: RT, izin: { 'blud.dpa': 'EDIT' }, versi: '-' }] })
  cek('C8 skema menolak menu milik modul lain', !asing.success)
  const tom = kode('app/(dashboard)/admin/_panels/TabelOrangModul.tsx')
  const pa = kode('app/(dashboard)/admin/_panels/TabPusatAkses.tsx')
  cek('C9 tabel & berkas orang memakai aturan sel yang sama', ['pilihanSah(', 'pasangTugas(', 'khususUntukDisimpan('].every((f) => tom.includes(f) && pa.includes(f)))
  // W7 sejak gabungan 7 Des: ringkasan selalu tampil (di luar syarat lipatan), yang khusus selalu dijabarkan.
  cek('C10 W7: ringkasan modul tampil tanpa syarat lipatan, baris menu lewat menuDijabarkan',
    pa.includes('{b.punyaMenu && b.terbuka && blok && (() => {') && pa.includes('const lengkap = buka[b.kunci] ?? false;')
    && pa.includes('const dijabarkan = menuDijabarkan(blok.menus, draf, blok.orang, lengkap);') && pa.includes('{dijabarkan.map(m => {'))
  cek('C11 W9: pasang lagi bawaannya mati & hanya saat ganti peran', pa.includes('const [pasangLagi, setPasangLagi] = useState(false);')
    && pa.includes('pasang_lagi_menu: peranBerubah && pasangLagi'))
  cek('C12 W9: skema bawaan false', kode('lib/data/admin-schemas.ts').includes('pasang_lagi_menu: z.boolean().default(false)'))
  // ── Gabungan 7 Des (konsep §2.4a): tabel orang × menu hidup di Pusat Akses, tab Peran tinggal aturan bawaan.
  const peran = kode('app/(dashboard)/admin/_panels/MenuAccessPanel.tsx')
  const klien = kode('app/(dashboard)/admin/admin-client.tsx')
  cek('C13 tabel orang × menu dirender Pusat Akses (tampilan "Semua orang"), bukan tab Peran',
    pa.includes("{tampilan === 'semua' && (") && pa.includes('<TabelOrangModul isSA modulAwal={modulTabel}') && !peran.includes('TabelOrangModul'))
  cek('C15 SATU pengingat belum-tersimpan untuk dua tampilan (tabel melapor lewat onKotor)',
    !tom.includes('useIngatkanBelumTersimpan') && tom.includes('onKotor?.(jumlahBerubah)') && tom.includes('return () => onKotor?.(0)')
    && pa.split('useIngatkanBelumTersimpan(').length === 2 && pa.includes('? (kotorTabel ?') && pa.includes(': (berubah ?') && pa.includes('onKotor={setKotorTabel}'))
  const badan = (teks: string, awal: string) => { const i = teks.indexOf(awal); return i < 0 ? '' : teks.slice(i, teks.indexOf('\n  }', i)) }
  const ganti = badan(pa, 'async function gantiTampilan'), buka = badan(pa, 'async function bukaOrang')
  const TANYA = 'if (!(await bolehTinggalkanHalaman(JUDUL_BUANG))) return;'
  cek('C16 "Bandingkan di tabel": tanya dulu → baru pindah tampilan',
    ganti.indexOf(TANYA) > 0 && ganti.indexOf('setTampilan(ke);') > ganti.indexOf(TANYA))
  cek('C17 buka orang (daftar kiri, nama di tabel, akun baru): tanya dulu → pindah',
    buka.indexOf(TANYA) > 0 && buka.indexOf('setPilih(id);') > buka.indexOf(TANYA) && buka.indexOf("setTampilan('satu');") > buka.indexOf(TANYA)
    && pa.includes('onClick={() => void bukaOrang(o.id)}') && pa.includes('onBukaOrang={id => void bukaOrang(id)}')
    && pa.includes('if (id) await bukaOrang(id);') && !pa.includes('onClick={() => setPilih(o.id)}'))
  cek('C18 efek pemuat berkas ikut `tampilan` (tiap ganti tampilan dimuat ulang: draf dibuang, sidik segar sesudah tabel menulis); daftar ikut',
    pa.includes('useEffect(() => { if (pilih) void muatBerkas(pilih); }, [pilih, muatBerkas, tampilan]);')
    && pa.includes("useEffect(() => { if (tampilan === 'satu') void muatDaftar(); }, [muatDaftar, tampilan]);"))
  cek('C19 SETUJUI permintaan bertanya dulu sebelum menyetel ulang draf', badan(pa, 'const bawaKeForm = useCallback(').indexOf(TANYA) > 0
    && badan(pa, 'const bawaKeForm = useCallback(').indexOf(TANYA) < badan(pa, 'const bawaKeForm = useCallback(').indexOf('permintaanRef.current = q;'))
  const pindah = badan(klien, 'async function pindahTab')
  cek('C20 rel Admin: pindah bagian bertanya dulu (tombol rel bukan <a href>)',
    pindah.includes('if (id !== tab && !(await bolehTinggalkanHalaman())) return;') && klien.includes('onClick={() => void bukaMenu(m)}')
    && badan(klien, 'async function bukaMenu').includes('await pindahTab(v[0].id);')
    && !klien.includes('onClick={()=>{setTab(t.id);setRail(false);}}'))

  // ── Rel diringkas 7 Des (konsep §2.4b): 16 menu jadi 10, tujuan (`Tab`) tetap 16.
  const menuRel = [...klien.matchAll(/label: '([^']+)',\s*icon: <\w+ size=\{15\}/g)].map((m) => m[1])
  cek('C25 rel: sepuluh menu, urutannya', sama(menuRel, ['Pusat Akses', 'Peran', 'Sakelar & Pemeliharaan', 'Pemeriksaan',
    'Tugas terjadwal', 'Drive & Backup', 'Sesi Aktif', 'Insiden', 'Jejak Audit', 'Komunikasi']))
  const TUJUAN = ['sessions', 'app-control', 'insiden', 'pusat-akses', 'menu-access', 'security-status', 'broadcast', 'audit-trail',
    'email-notif', 'promotion', 'rima-feedback', 'pemeriksaan', 'tinjauan', 'pemeliharaan', 'drive-backup', 'tugas-terjadwal']
  const grup = klien.slice(klien.indexOf('const GRUP:'), klien.indexOf('const terlihat ='))
  cek('C26 keenam belas tujuan tetap punya tempat di rel (pintasan setTab/keTab tidak ada yang yatim)',
    TUJUAN.every((id) => grup.includes(`id: '${id}'`)) && TUJUAN.every((id) => klien.includes(`tab === '${id}'`)))
  const pilihSub = badan(klien, 'async function pilihSub')
  cek('C27 deret tombol bertanya dulu, lalu menyetel tampilan + tujuan',
    pilihSub.indexOf('if (!(await bolehTinggalkanHalaman(JUDUL_BUANG))) return;') > 0
    && pilihSub.indexOf('setTab(s.id);') > pilihSub.indexOf('bolehTinggalkanHalaman') && pilihSub.includes('if (s.tampilan) setTampilanAkses(s.tampilan);'))
  const SA = ['pusat-akses', 'tinjauan', 'promotion', 'pemeliharaan', 'pemeriksaan', 'tugas-terjadwal', 'drive-backup', 'insiden']
  const barisTujuan = (id: string) => grup.split('\n').filter((l) => l.includes(`id: '${id}'`))
  cek('C28 tujuan khusus Super Admin bertanda `sa`, yang terbuka untuk Admin Staff tidak',
    SA.every((id) => barisTujuan(id).length > 0 && barisTujuan(id).every((l) => l.includes('sa: true')))
    && TUJUAN.filter((id) => !SA.includes(id)).every((id) => barisTujuan(id).every((l) => !l.includes('sa: true'))))
  cek('C29 menu tanpa tujuan yang boleh dilihat tidak digambar; satu tujuan tersisa = rel menyebut tujuan itu',
    klien.includes('g.items.filter(m => terlihat(m).length > 0) })).filter(g => g.items.length > 0)')
    && klien.includes('const terlihat = (m: MenuRel) => m.subs.filter(s => isSA || !s.sa);')
    && klien.includes('return v.length === 1 && m.subs.length > 1 ? v[0].label : m.label;')
    && klien.includes("useState<Tab>(isSA ? 'pusat-akses' : 'menu-access')"))
  cek('C30 Pemeriksaan & Status satu halaman: temuan (SA) di atas, Status di bawah; pintasan Status menggulir ke sana',
    klien.includes("{(tab === 'pemeriksaan' || tab === 'security-status') && (") && klien.includes('<div id="ap-status"')
    && /\{isSA && \(\s*<TabPemeriksaan/.test(klien) && klien.includes("document.getElementById('ap-status')?.scrollIntoView("))
  cek('C31 lencana rel Pusat Akses = antrean akses + promosi menunggu; panel promosi melapor jumlahnya',
    klien.includes('lencana: antrean.length + promosiMenunggu') && klien.includes('<PromotionRequestsPanel onJumlahMenunggu={setPromosiMenunggu}/>')
    && kode('app/(dashboard)/admin/_panels/PromotionRequestsPanel.tsx').includes("if (tab === 'PENDING') onJumlahMenunggu?.(data.length);"))
  cek('C32 sakelar Satu/Semua orang digambar rel (satu deret dengan Tinjauan & Promosi), bukan Pusat Akses sendiri',
    !pa.includes('role="tablist"') && /id: 'pusat-akses', tampilan: 'semua', label: 'Semua orang'/.test(klien))
  cek('C21 tampilan dipegang induk: pintasan ATUR selalu "Satu orang", tab Peran membuka "Semua orang"',
    klien.includes("const bukaOrang = useCallback((id: number) => { setPilihOrang(id); setTampilanAkses('satu'); setTab('pusat-akses'); }, []);")
    && klien.includes("keSemuaOrang={isSA ? () => { setTampilanAkses('semua'); setTab('pusat-akses'); } : undefined}")
    && klien.includes('tampilan={tampilanAkses} setTampilan={setTampilanAkses}') && !klien.includes("setPilihOrang(id); setTab('pusat-akses');"))
  cek('C22 tautan dua arah: nama di tabel → berkas, kartu modul → tabel modul itu',
    tom.includes('onClick={() => onBukaOrang(o.id)}') && pa.includes("onClick={() => void gantiTampilan('semua', b.kunci)}")
    && tom.includes('useState(() => MENU_APPS.find(a => a.key === modulAwal)?.key ?? MENU_APPS[0].key)'))
  cek('C23 daftar orang membawa jumlah menu khusus', kode('app/api/admin/pusat-akses/route.ts').includes('(SELECT COUNT(*) FROM menu_user_access x WHERE x.user_id = u.id) AS menu_khusus')
    && pa.includes('{Number(o.menu_khusus) > 0 &&'))
  cek('C24 saringan "Yang berbeda dari perannya" lewat modulBerbeda (satu aturan)',
    pa.includes('pintuDraf.filter(b => modulBerbeda(b, draGrant, berkas.appAccess,') && pa.includes("{(saring === 'beda' ? pintuBerbeda : pintuDraf).map(b => {"))
  cek('C14 W2: Tinjauan menguraikan menu khusus, Excel ikut',
    sama(uraikanMenuKhusus(`${BBA}|${BBA}.pengadaan|EDIT;${BBA}|${BBA}.hantu|EDIT`), ['Buku Besar Aset · Pengadaan: Ubah'])
    && kode('lib/admin/tinjauan-baris.ts').includes("'Menu khusus', 'Akses berjangka'"))
}

// ── D. DB sungguhan ──────────────────────────────────────────────────────────
{
  const { sql, withTransaction } = await import('../lib/data/db')
  const { daftarOrangModul, simpanBorongan, BoronganDitolakError } = await import('../lib/admin/izin-per-modul')
  const { simpanBerkasOrang } = await import('../lib/admin/pusat-akses')
  const { daftarTinjauan } = await import('../lib/admin/tinjauan')
  const bersih = async () => {
    await sql`DELETE FROM menu_user_access WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'uji.tk2.%')`
    await sql`DELETE FROM users WHERE username LIKE 'uji.tk2.%'`
  }
  try {
    await bersih()
    await sql`INSERT INTO users (username, email, password_hash, role, status, nama_lengkap) VALUES
      ('uji.tk2.aset', 'uji.tk2.aset@lokal', 'x', ${RT}, 'AKTIF', 'Uji Buku Aset'),
      ('uji.tk2.pengadaan', 'uji.tk2.pengadaan@lokal', 'x', ${RT}, 'AKTIF', 'Uji Pengadaan')`
    const ids = await sql`SELECT id, username FROM users WHERE username LIKE 'uji.tk2.%' ORDER BY username` as { id: number; username: string }[]
    const idAset = Number(ids.find((x) => x.username === 'uji.tk2.aset')!.id)
    const idPg = Number(ids.find((x) => x.username === 'uji.tk2.pengadaan')!.id)

    const awal = await daftarOrangModul(BBA)
    const a = awal.orang.find((o) => o.id === idAset), p = awal.orang.find((o) => o.id === idPg)
    cek('D1 kedua akun RUMAH TANGGA tampil berdampingan dengan bawaan perannya',
      !!a && !!p && a.efektif[`${BBA}.aset`] === 'EDIT' && p.efektif[`${BBA}.pengadaan`] === 'LIHAT')

    const khususPg = { [`${BBA}.aset`]: 'LIHAT', [`${BBA}.master`]: 'LIHAT', [`${BBA}.pengadaan`]: 'EDIT', [`${BBA}.penawaran`]: 'EDIT' } as Record<string, Izin>
    // Basi: akun aset mengirim versi salah → SELURUHNYA batal, akun pengadaan pun tidak tertulis.
    let basi: unknown = null
    try {
      await simpanBorongan(BBA, [
        { userId: idPg, roleAwal: RT, izin: khususPg, versi: p!.versi },
        { userId: idAset, roleAwal: RT, izin: { [`${BBA}.master`]: 'LIHAT' }, versi: 'basi' },
      ], 1)
    } catch (e) { basi = e }
    const sesudahBasi = await sql`SELECT COUNT(*) AS n FROM menu_user_access WHERE user_id IN (${[idAset, idPg]})` as { n: number }[]
    cek('D2 satu orang basi → 409 BERUBAH dan nol baris tertulis (semua-atau-tidak)',
      basi instanceof BoronganDitolakError && (basi as InstanceType<typeof BoronganDitolakError>).kode === 'BERUBAH' && Number(sesudahBasi[0].n) === 0)

    let peranBeda: unknown = null
    try { await simpanBorongan(BBA, [{ userId: idPg, roleAwal: 'PROGRAM', izin: khususPg, versi: p!.versi }], 1) } catch (e) { peranBeda = e }
    cek('D3 peran yang dilihat layar beda → PERAN_BERUBAH', peranBeda instanceof BoronganDitolakError && (peranBeda as InstanceType<typeof BoronganDitolakError>).kode === 'PERAN_BERUBAH')

    const h = await simpanBorongan(BBA, [{ userId: idPg, roleAwal: RT, izin: khususPg, versi: p!.versi }], 1)
    const lagi = (await daftarOrangModul(BBA)).orang.find((o) => o.id === idPg)!
    cek('D4 simpan: petugas pengadaan Ubah Pengadaan, Lihat Buku Aset', h.ditulis.length === 1
      && lagi.efektif[`${BBA}.pengadaan`] === 'EDIT' && lagi.efektif[`${BBA}.aset`] === 'LIHAT')
    const ulang = await simpanBorongan(BBA, [{ userId: idPg, roleAwal: RT, izin: khususPg, versi: lagi.versi }], 1)
    cek('D5 isi sama → tidak menulis (jejak audit tidak berbohong)', ulang.ditulis.length === 0)

    const tinjau = (await daftarTinjauan()).find((b) => b.id === idPg)
    cek('D6 Tinjauan memuat menu khusus orang itu', !!tinjau && tinjau.menuKhusus.includes('Buku Besar Aset · Pengadaan: Ubah'))

    // W9: ganti peran RUMAH TANGGA → PROGRAM. Bawaan BBA PROGRAM: Rencana & Penawaran Ubah, sisanya Lihat.
    // Pengadaan:Ubah masih berbeda (dipasang lagi); Buku Aset/Master:Lihat & Penawaran:Ubah sama (tidak).
    const hasil = await simpanBerkasOrang({
      userId: idPg, role: 'PROGRAM', appAccess: [], menu: {}, versi: {}, alasan: 'uji tahap 2', roleAwal: RT,
      olehUserId: 1, pasangLagiMenu: true,
    })
    const sisa = await sql`SELECT menu_key, izin FROM menu_user_access WHERE user_id = ${idPg} ORDER BY menu_key` as { menu_key: string; izin: string }[]
    cek(`D7 W9 pasang lagi hanya yang masih berbeda di peran baru (${sisa.map((r) => `${r.menu_key}=${r.izin}`).join(', ')})`,
      hasil.izinDipasangLagi === 1 && sisa.length === 1 && sisa[0].menu_key === `${BBA}.pengadaan` && sisa[0].izin === 'EDIT')

    await withTransaction(async ({ tx }) => { await tx`UPDATE users SET role = ${RT} WHERE id = ${idPg}` })
    await sql`INSERT INTO menu_user_access (user_id, app_key, menu_key, izin) VALUES (${idPg}, ${BBA}, ${`${BBA}.pengadaan`}, 'EDIT')
      ON DUPLICATE KEY UPDATE izin = VALUES(izin)`
    const tanpa = await simpanBerkasOrang({
      userId: idPg, role: 'PROGRAM', appAccess: [], menu: {}, versi: {}, alasan: 'uji tahap 2', roleAwal: RT, olehUserId: 1,
    })
    const sisa2 = await sql`SELECT COUNT(*) AS n FROM menu_user_access WHERE user_id = ${idPg}` as { n: number }[]
    cek('D8 tanpa centang: aturan lama tetap (semua perkecualian dihapus)', tanpa.izinDipasangLagi === 0 && Number(sisa2[0].n) === 0)
  } catch (e) {
    cek(`D DB: ${(e as Error).message}`, false)
  } finally {
    try { await bersih() } catch { /* */ }
  }
}

console.log(`\n${lulus} lulus, ${gagal.length} gagal`)
for (const g of gagal) console.log('  GAGAL ' + g)
process.exit(gagal.length ? 1 : 0)
