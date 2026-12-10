'use client';
// app/(dashboard)/admin/_panels/TabPusatAkses.tsx — satu orang, satu halaman.
// Konsep: docs/konsep/sistem/CONCEPT-pusat-akses-satu-pintu.md §4.5 & §16.4 (Tahap 5 / Fase C).
//
// Menggantikan alur "cari orang → tombol ATUR → modal → tutup → tombol MENU → modal
// lain → tombol ROLE → modal ketiga". Tiga penyimpanan terpisah yang bisa berhenti di
// tengah, dan tidak satu layar pun yang bisa menjawab "apa yang sebenarnya bisa
// dilakukan orang ini".
//
// TIGA hal yang menentukan bentuknya:
//
//   1. **Kolom sebab.** Tiap baris modul menyebut KENAPA pintunya terbuka, bukan cuma
//      bahwa ia terbuka. Modal lama menampilkan sepuluh centang tanpa membedakan
//      "terbuka karena peran" dari "terbuka karena diberi akses" — jadi mencabut
//      centang pada seorang ADMIN terlihat seperti menutup pintu, padahal tidak
//      menutup apa-apa (T-6). Kotak yang tidak berarti DIMATIKAN, dan kalimatnya yang
//      menjelaskan. Kotak mati tanpa sebab adalah keluhan UX yang sudah tercatat (L79c).
//   2. **Menu bersarang di bawah modulnya**, bukan modal terpisah — menu yang diatur
//      untuk orang yang pintunya tertutup tidak berarti apa-apa, dan susunan bersarang
//      membuat urutan itu terlihat.
//   3. **Satu Simpan untuk seluruh halaman**, satu transaksi. Pengingat belum-tersimpan
//      memakai `lib/shared/belum-tersimpan.ts` yang sudah ada.
//
// Sejak 2026-12-07 (CONCEPT-pusat-kendali §2.4a) tab ini punya DUA tampilan atas pengaturan yang
// sama: "Satu orang" (berkas di bawah) dan "Semua orang" (tabel orang × menu, dulu di tab Peran).
// Hanya SATU yang boleh memegang isian belum tersimpan pada satu waktu — slot pengingatnya satu —
// jadi tiap perpindahan (tampilan, orang) bertanya dulu lewat `bolehTinggalkanHalaman`, lalu
// berkasnya dimuat ulang: tabel bisa baru saja menulis izin orang yang sama (sidik basi = 409).
// Sakelar tampilannya digambar `admin-client` (§2.4b: satu deret dengan Tinjauan & Promosi).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Search, Save, RotateCcw, ChevronDown, ChevronRight, KeyRound, Power, LogOut,
  Archive, Trash2, UserPlus, PackageOpen, PackagePlus, ShieldAlert, Info, Unlock, X,
  History, CalendarClock, Inbox, Check, Hourglass, ShieldCheck, ArrowRight,
} from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import { confirmDialog, promptDialog } from '@/components/ui/ConfirmDialog';
import { bolehTinggalkanHalaman, useIngatkanBelumTersimpan } from '@/lib/shared/belum-tersimpan';
import { fetchJson } from '@/lib/shared/api';
import { ROLE_LABELS } from '@/lib/constants';
// Dari berkas DAUN, bukan dari `pusat-akses.ts` yang membaca DB — lihat kepala
// `pintu-akses.ts` untuk sebabnya (halaman /admin sempat balas 500 karenanya).
import { barisPintu, grantMubazirDari, grantYangBerarti, type BerkasOrang } from '@/lib/admin/pintu-akses';
// Berkas DAUN juga — aturan tenggatnya murni, dan panel ini yang memakainya untuk
// menyusun kalimat "12 hari lagi" tanpa menghitungnya sendiri.
import { labelJangka, perluPerhatian, jangkaYangBerarti, HARI_PERINGATAN } from '@/lib/admin/berjangka-baris';
import { hitungSuntinganPaket, type DrafAkses } from '@/lib/admin/jejak-paket';
// Berkas DAUN juga — kalimat umur antrean & nama modul, tanpa berkas ini menghitungnya
// sendiri. Tipe `BarisAntrean` ikut dari sana, bukan dari lapisan server (yang menyeret
// mysql2 ke bundel peramban lewat satu impor NILAI — preseden Tahap 5).
import { labelModul, umurPermintaan, type BarisAntrean } from '@/lib/admin/permintaan-baris';
// D1 (T-8) — dropdown peran yang SAMA dengan yang dipakai panel Kelola User di Usulan.
// Penanda kuota, opsi penuh dimatikan, dan kalimat konfirmasinya lahir dari satu tempat.
import PilihPeran, { konfirmasiUbahPeran, segarkanStatKuota, useStatKuota } from '@/components/admin/PilihPeran';
import { ALL_ROLES } from './_shared';
// Pusat Kendali W7/W8/W9 — aturan sel yang SAMA dengan tabel orang × menu (tampilan "Semua orang").
import { aplikasiMenu } from '@/lib/registry/menu-apps';
import { LABEL_IZIN } from '@/lib/admin/tugas-menu';
import { teksPerModul } from '@/lib/admin/ringkas-jejak';
import { khususUntukDisimpan, menuDijabarkan, modulBerbeda, pasangTugas, pilihanSah, ringkasIzin } from '@/lib/admin/tabel-orang-menu';
import { TabelOrangModul } from './TabelOrangModul';

type Izin = 'EDIT' | 'LIHAT' | 'TIDAK';
type Orang = {
  id: number; username: string; nama_lengkap: string | null; email: string | null;
  role: string; status: string; last_login: string | null;
  deleted_at: string | null; sesi_aktif: number;
  /** Jumlah baris izin menu yang tersimpan khusus untuk orang ini (semua modul). */
  menu_khusus: number;
};
export type TampilanAkses = 'satu' | 'semua';

const JUDUL_BUANG = 'Buang perubahan yang belum disimpan?';
type Paket = { nama: string; keterangan: string; app_access: string[]; menu: Record<string, Record<string, Izin>> };
type Peristiwa = { id: number; jenis: string; detail: string | null; pelaku: string | null; waktu: string };
type Jejak = {
  kehilanganPemilik: { tabel: string; kolom: string; jumlah: number }[];
  ikutTerhapus: { tabel: string; kolom: string; jumlah: number }[];
  totalKehilangan: number; totalTerhapus: number;
};


const tgl = (v: string | null) => v ? new Date(v).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const waktuLengkap = (v: string) => new Date(v).toLocaleString('id-ID', {
  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
});

/**
 * Warna per jenis peristiwa. Dipisah menurut ARAHNYA, bukan menurut seberapa serius:
 * memberi akses hijau, mencabut & menghapus merah, ganti peran kuning. Yang dicari orang
 * di garis waktu hampir selalu "kapan sesuatu DIAMBIL", dan itu harus terbaca sekilas.
 */
const JENIS_BADGE: Record<string, string> = {
  ACCESS_GRANT:  'badge-green',
  ACCESS_REVOKE: 'badge-red',
  ROLE_CHANGE:   'badge-yellow',
  USER_ARCHIVE:  'badge-yellow',
  USER_DELETE:   'badge-red',
  USER_CREATE:   'badge-cyan',
};

/**
 * `pilih` dipegang INDUKNYA, bukan komponen ini. Sebabnya tombol ATUR di layar Tinjauan:
 * ia memindahkan orangnya ke sini, dan satu-satunya cara lain adalah menyalin prop itu
 * ke state lokal lewat efek — yang berarti dua salinan "siapa yang sedang dibuka" dan
 * satu efek yang harus menjaganya tetap sama. State terkendali membuang keduanya.
 */
export function TabPusatAkses(
  { pilih, setPilih, antrean, muatAntrean, tampilan, setTampilan }: {
    pilih: number | null; setPilih: (id: number | null) => void;
    /** Dipegang induknya, alasan yang sama dengan `pilih`: tab Peran bisa membuka langsung "Semua orang". */
    tampilan: TampilanAkses; setTampilan: (t: TampilanAkses) => void;
    /**
     * P4 — antrean permintaan akses. Dipegang INDUKNYA karena lencana angka di rel
     * harus menyala tanpa tab ini pernah dibuka; alasan yang sama dengan `temuan` P10.
     * Sesuatu yang menunggu tidak boleh cuma diketahui oleh yang kebetulan mengklik.
     */
    antrean: BarisAntrean[];
    muatAntrean: () => Promise<void>;
  },
) {
  const [daftar, setDaftar]   = useState<Orang[]>([]);
  // T19 — tiga keadaan. Dengan `daftar` saja, "sedang dimuat" dan "gagal dimuat" sama-sama
  // berbunyi "Tidak ada yang cocok · 0 orang": admin bisa mengira seluruh akun lenyap.
  const [daftarMuat, setDaftarMuat] = useState<'memuat' | 'gagal' | 'ada'>('memuat');
  const [cari, setCari]       = useState('');
  const [arsip, setArsip]     = useState(false);
  const [berkas, setBerkas]   = useState<BerkasOrang | null>(null);
  const [sibuk, setSibuk]     = useState(false);
  const [paket, setPaket]     = useState<Paket[]>([]);
  const [buka, setBuka]       = useState<Record<string, boolean>>({});

  // ── Draf: apa yang ada di layar, belum tentu apa yang tersimpan ──────────
  const [draRole, setDraRole]   = useState('');
  const [draGrant, setDraGrant] = useState<string[]>([]);
  const [draMenu, setDraMenu]   = useState<Record<string, Record<string, Izin>>>({});
  const [draJangka, setDraJangka] = useState<Record<string, { berakhir: string; alasan: string }>>({});
  const [jangkaBuka, setJangkaBuka] = useState<Record<string, boolean>>({});
  // T6 — nama paket BESERTA isi form sesaat sesudah ia diterapkan, supaya "berapa hal
  // disunting sesudahnya" bisa dihitung saat Simpan, bukan dikarang.
  const [asalPaket, setAsalPaket] = useState<{ nama: string; sesudah: DrafAkses } | null>(null);
  const [buatBuka, setBuatBuka]   = useState(false);
  const [paketBuka, setPaketBuka] = useState(false);
  const [garis, setGaris]         = useState<Peristiwa[] | null>(null);
  const [garisBulan, setGarisBulan] = useState(12);
  const [antreanBuka, setAntreanBuka] = useState(true);
  // Alasan yang DITULIS PEMOHON, disimpan sampai tombol Simpan ditekan. §12 P9
  // menyebut terus terang bahwa persetujuan tidak ditanya alasannya lagi — jadi
  // kotaknya sudah terisi, bukan kosong menunggu admin mengarang kalimat kedua untuk
  // keputusan yang alasannya sudah ada di depan matanya.
  const [alasanSiap, setAlasanSiap] = useState<string | null>(null);
  // W9 — pasang lagi perkecualian lama yang masih berbeda dari bawaan peran baru. Bawaan mati.
  const [pasangLagi, setPasangLagi] = useState(false);
  const [bawaanBaru, setBawaanBaru] = useState<Record<string, Record<string, Izin>>>({});
  // Tampilan "Semua orang": jumlah orang yang belum disimpan di tabel (dilaporkan tabelnya) & modul awalnya.
  const [kotorTabel, setKotorTabel] = useState(0);
  const [modulTabel, setModulTabel] = useState<string | undefined>(undefined);
  const [saring, setSaring] = useState<'semua' | 'beda'>('semua');
  /**
   * Permintaan yang sedang "dibawa" ke form seseorang.
   *
   * REF, bukan state, dan itu yang membuat urutannya bisa dipercaya: memilih orang lain
   * menyalakan efek pemuat berkas, sementara mencentang modulnya baru boleh terjadi
   * SESUDAH berkas itu mendarat (pemuatnya menyetel ulang seluruh draf). State akan
   * masuk daftar dependensi pemuatnya lalu memuat ulang tiap kali ia berubah — dan
   * pemuatan ulang itu persis yang menghapus centang yang baru saja dipasang.
   */
  const permintaanRef = useRef<BarisAntrean | null>(null);
  const statKuota = useStatKuota();

  const muatDaftar = useCallback(async () => {
    const p = new URLSearchParams();
    if (cari.trim()) p.set('cari', cari.trim());
    if (arsip) p.set('arsip', '1');
    setDaftarMuat('memuat');
    const j = await fetchJson(`/api/admin/pusat-akses?${p}`) as { ok: boolean; data?: Orang[] };
    if (j.ok && j.data) { setDaftar(j.data); setDaftarMuat('ada'); }
    else setDaftarMuat('gagal');
  }, [cari, arsip]);

  const muatBerkas = useCallback(async (id: number) => {
    setSibuk(true);
    const j = await fetchJson(`/api/admin/pusat-akses?userId=${id}`) as { ok: boolean; data?: BerkasOrang; message?: string };
    setSibuk(false);
    if (!j.ok || !j.data) { toast.error(j.message ?? 'Gagal memuat berkas orang ini.'); return; }
    setBerkas(j.data);
    setDraRole(j.data.user.role);
    setDraMenu(Object.fromEntries(j.data.menu.map(m => [m.appKey, { ...m.orang }])));
    setPasangLagi(false);
    setBawaanBaru({});
    setDraJangka({ ...j.data.jangka });
    setJangkaBuka({});
    setAsalPaket(null);
    setGaris(null);

    // P4 — permintaan yang dibawa ke sini dicentangkan SESUDAH berkasnya mendarat,
    // bukan sebelumnya: pemuat ini menyetel ulang seluruh draf, jadi centang yang
    // dipasang lebih dulu akan terhapus tanpa satu pun gejala.
    //
    // Yang terjadi cuma MENGISI FORM (aturan 11.1). Tidak ada satu baris pun yang
    // ditulis sampai admin membaca layarnya dan menekan Simpan — dan Simpan itu jalur
    // yang sudah membawa kunci per-modul, kuota peran, sidik jari menu, dan alasan P9.
    const q = permintaanRef.current;
    if (q && q.userId === id) {
      permintaanRef.current = null;
      setDraGrant([...new Set([...j.data.appAccess, q.appKey])]);
      setAlasanSiap(q.alasan);
      toast.success(`Permintaan ${labelModul(q.appKey)} dimasukkan ke form. Periksa dulu, baru Simpan.`);
    } else {
      setDraGrant([...j.data.appAccess]);
      setAlasanSiap(null);
    }
  }, []);

  /**
   * SETUJUI = mengisi form orang itu, lalu berhenti. Sengaja BUKAN satu klik yang
   * langsung menulis: endpoint tulis kedua berarti set aturan kedua, dan itu sudah
   * tiga kali melahirkan lubang nyata di modul BLUD (L78/L80/L82).
   */
  const bawaKeForm = useCallback(async (q: BarisAntrean) => {
    // Memuat berkas menyetel ulang seluruh draf — isian orang yang sedang dibuka ditanyakan dulu.
    if (!(await bolehTinggalkanHalaman(JUDUL_BUANG))) return;
    permintaanRef.current = q;
    // Kalau orangnya sudah terbuka, efek pemuat TIDAK akan jalan lagi (`pilih` tidak
    // berubah) — jadi pemuatnya dipanggil sendiri. Kalau berganti orang, biarkan efek
    // yang memanggil: dua pemuatan berbarengan untuk satu orang bisa mendarat terbalik.
    if (pilih === q.userId) await muatBerkas(q.userId);
    else setPilih(q.userId);
  }, [pilih, muatBerkas, setPilih]);

  const tolakPermintaan = useCallback(async (q: BarisAntrean) => {
    // Sebabnya WAJIB, dan justru di sinilah gesekan itu memang tempatnya (aturan 11.4):
    // penolakan tanpa sebab mengirim orangnya kembali bertanya lewat WhatsApp — antrean
    // yang persis sedang dipindahkan ke dalam aplikasi.
    const catatan = await promptDialog({
      title: `Tolak permintaan ${q.username}?`,
      message: `Orang ini meminta ${labelModul(q.appKey)} dengan alasan: "${q.alasan}".

`
        + 'Alasan penolakan di bawah akan dikirim ke yang bersangkutan tanpa diubah.',
      label: 'Alasan penolakan',
      placeholder: 'Contoh: datanya cukup diminta ke Bagian Keuangan, tidak perlu akses modulnya',
      confirmLabel: 'Tolak dan kirim alasannya',
      variant: 'danger',
      minLength: 10,
      maxLength: 255,
    });
    if (catatan === null) return;
    setSibuk(true);
    const j = await fetchJson('/api/admin/permintaan-akses', {
      method: 'PATCH', body: JSON.stringify({ id: q.id, catatan }),
    }) as { ok: boolean; message?: string };
    setSibuk(false);
    if (!j.ok) { toast.error(j.message ?? 'Gagal menolak.'); return; }
    toast.success(j.message ?? 'Permintaan ditolak.');
    await muatAntrean();
  }, [muatAntrean]);

  // P8 — garis waktu dimuat SAAT DIMINTA, bukan bersama berkasnya. Ia menyapu tabel
  // audit yang paling besar di basis data ini, dan pertanyaan "apa yang pernah terjadi
  // pada orang ini" tidak ditanyakan tiap kali sebuah nama diklik.
  const muatGaris = useCallback(async (id: number) => {
    setSibuk(true);
    const j = await fetchJson(`/api/admin/pusat-akses?userId=${id}&garisWaktu=1`) as
      { ok: boolean; data?: Peristiwa[]; bulan?: number; message?: string };
    setSibuk(false);
    if (!j.ok || !j.data) { toast.error(j.message ?? 'Gagal memuat garis waktu.'); return; }
    setGaris(j.data);
    if (j.bulan) setGarisBulan(j.bulan);
  }, []);

  /* eslint-disable-next-line react-hooks/set-state-in-effect -- pemuatan awal & saat penyaring berubah; pola muat-awal yang dipakai seluruh panel di folder ini. */
  useEffect(() => { if (tampilan === 'satu') void muatDaftar(); }, [muatDaftar, tampilan]);
  // `tampilan` ikut: tiap ganti tampilan berkas dimuat ulang — drafnya dibuang (sudah ditanyakan), dan tabel
  // "Semua orang" bisa baru saja menulis izin orang ini (berkas bersidik lama ditolak 409 saat disimpan).
  /* eslint-disable-next-line react-hooks/set-state-in-effect -- ganti orang = ganti konteks, muat berkasnya. */
  useEffect(() => { if (pilih) void muatBerkas(pilih); }, [pilih, muatBerkas, tampilan]);
  const muatPaket = useCallback(async () => {
    const j = await fetchJson('/api/admin/pusat-akses?paket=1') as { ok: boolean; data?: Paket[] };
    if (j.ok && j.data) setPaket(j.data);
  }, []);
  /* eslint-disable-next-line react-hooks/set-state-in-effect -- pemuatan awal daftar paket. */
  useEffect(() => { void muatPaket(); }, [muatPaket]);

  // Ganti peran MEMBUANG perkecualian menu — aturan yang sudah berlaku di jalur lama
  // (perkecualian diberikan dalam konteks jabatan). Layarnya wajib ikut berganti
  // konteks, bukan cuma memindahkan sasaran simpan (L78b): bagian menunya dikunci dan
  // draf-nya dikosongkan, supaya tidak ada yang menyunting sesuatu yang akan dibuang.
  const peranBerubah = Boolean(berkas) && draRole !== berkas!.user.role;

  // W9 — bawaan peran BARU (kode + aturan peran di Admin Panel) untuk modul yang punya
  // perkecualian, supaya spanduk bisa menyebut "Pengadaan: Ubah → Lihat", bukan sekadar "dihapus".
  const modulKhusus = useMemo(() => (berkas?.menu ?? []).filter(m => Object.keys(m.orang).length > 0).map(m => m.appKey), [berkas]);
  useEffect(() => {
    if (!peranBerubah || modulKhusus.length === 0) return;
    let batal = false;
    void Promise.all(modulKhusus.map(async app => {
      const j = await fetchJson(`/api/admin/menu-access?appKey=${app}&role=${encodeURIComponent(draRole)}`) as { ok: boolean; efektif?: Record<string, Izin> };
      return [app, j.ok && j.efektif ? j.efektif : {}] as const;
    })).then(hasil => { if (!batal) setBawaanBaru(Object.fromEntries(hasil)); });
    return () => { batal = true; };
  }, [peranBerubah, draRole, modulKhusus]);

  const pintuDraf = useMemo(
    () => berkas ? barisPintu(draRole, draGrant) : [],
    [berkas, draRole, draGrant],
  );

  // Modul tempat orang ini berbeda dari perannya — saringan "Yang berbeda dari perannya".
  const pintuBerbeda = useMemo(
    () => berkas ? pintuDraf.filter(b => modulBerbeda(b, draGrant, berkas.appAccess,
      draMenu[b.kunci], berkas.menu.find(m => m.appKey === b.kunci)?.orang)) : [],
    [berkas, pintuDraf, draGrant, draMenu],
  );

  // T17 — centang yang tidak membuka apa pun. Kotaknya mati (pintunya terbuka lewat
  // peran), jadi dulu tidak ada cara membuangnya dari layar ini. Tombolnya MENGISI FORM
  // saja; yang menulis tetap Simpan, dan server mencatatnya sebagai pembersihan.
  const mubazirDraf = useMemo(
    () => berkas ? grantMubazirDari(draRole, draGrant) : [],
    [berkas, draRole, draGrant],
  );

  // Tanggal hari ini menurut peramban — dipakai HANYA untuk menyusun kalimat "n hari
  // lagi" di layar. Yang benar-benar memutuskan kapan akses dicabut adalah `CURDATE()`
  // di server, dan itu memang harus begitu: tenggat yang bergantung pada jam mesin
  // pembacanya akan berbeda-beda per orang yang membuka halaman yang sama.
  const hariIni = useMemo(() => {
    const d = new Date();
    const p2 = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  }, []);

  const berubah = useMemo(() => {
    if (!berkas) return false;
    if (draRole !== berkas.user.role) return true;
    const a = [...draGrant].sort().join(','), b = [...berkas.appAccess].sort().join(',');
    if (a !== b) return true;
    // Tenggat ikut dihitung "berubah" — kalau tidak, menyetel tanggal lalu meninggalkan
    // halaman tidak akan memicu peringatan belum-tersimpan, dan tombol Simpan tetap
    // mati sehingga tanggalnya tidak pernah bisa ditulis sama sekali.
    if (JSON.stringify(jangkaYangBerarti(draGrant, draJangka)) !== JSON.stringify(jangkaYangBerarti(berkas.appAccess, berkas.jangka))) return true;
    return berkas.menu.some(m => JSON.stringify(m.orang) !== JSON.stringify(draMenu[m.appKey] ?? {}));
  }, [berkas, draRole, draGrant, draMenu, draJangka]);

  // SATU pengingat untuk dua tampilan: yang berbicara tampilan yang sedang di layar.
  useIngatkanBelumTersimpan(
    tampilan === 'semua'
      ? (kotorTabel ? `${kotorTabel} orang di tabel izin menu belum disimpan. Kalau Anda pergi sekarang, perubahannya hilang.` : null)
      : (berubah ? 'Pengaturan akses orang ini belum disimpan. Kalau Anda pergi sekarang, perubahannya hilang.' : null),
  );

  /**
   * "Bandingkan di tabel" dari kartu modul. Sakelar tampilannya sendiri digambar rel Admin (`admin-client`,
   * bersama Tinjauan & Promosi) dan bertanya dengan cara yang sama. Berkas & daftar dimuat ulang oleh EFEK
   * yang ikut `tampilan` — bukan dipanggil dari sini (lint React menolak fungsi pemegang ref di blok render).
   */
  async function gantiTampilan(ke: TampilanAkses, modul?: string) {
    if (ke === tampilan) return;
    if (!(await bolehTinggalkanHalaman(JUDUL_BUANG))) return;
    if (modul) setModulTabel(modul);
    setTampilan(ke);
  }

  /** Buka berkas seseorang — dari daftar kiri, dari nama di tabel, atau sesudah akun baru dibuat. */
  async function bukaOrang(id: number) {
    if (id === pilih && tampilan === 'satu') return;
    if (!(await bolehTinggalkanHalaman(JUDUL_BUANG))) return;
    setPilih(id);
    setTampilan('satu');
  }

  function geserGrant(kunci: string, nyala: boolean) {
    setDraGrant(prev => nyala ? [...new Set([...prev, kunci])] : prev.filter(k => k !== kunci));
    // Mencabut centang ikut membuang tenggatnya. Kalau ditinggal, ia tersimpan sebagai
    // tenggat yatim yang akan mencabut akses ini LAGI kalau nanti diberikan ulang —
    // pencabutan yang tidak pernah diminta siapa pun.
    if (!nyala) {
      setDraJangka(prev => { const n = { ...prev }; delete n[kunci]; return n; });
      setJangkaBuka(prev => { const n = { ...prev }; delete n[kunci]; return n; });
    }
  }

  function geserJangka(kunci: string, isi: Partial<{ berakhir: string; alasan: string }>) {
    setDraJangka(prev => ({
      ...prev,
      [kunci]: { berakhir: prev[kunci]?.berakhir ?? '', alasan: prev[kunci]?.alasan ?? '', ...isi },
    }));
  }

  function lepasJangka(kunci: string) {
    setDraJangka(prev => { const n = { ...prev }; delete n[kunci]; return n; });
    setJangkaBuka(prev => ({ ...prev, [kunci]: false }));
  }

  function geserMenu(appKey: string, menuKey: string, nilai: '' | Izin) {
    setDraMenu(prev => {
      const blok = { ...(prev[appKey] ?? {}) };
      if (nilai === '') delete blok[menuKey]; else blok[menuKey] = nilai;
      return { ...prev, [appKey]: blok };
    });
  }

  async function terapkanPaket(p: Paket) {
    if (!berkas) return;
    // Paket MENGISI FORM, bukan menulis. Ia bukan ikatan hidup: menyunting satu paket
    // tidak boleh diam-diam mengubah wewenang belasan orang (§12 P1).
    const sebelum = JSON.stringify([[...draGrant].sort(), draMenu]);
    const grantBaru = [...new Set([...draGrant, ...p.app_access])];
    const menuBaru = { ...draMenu };
    for (const [app, peta] of Object.entries(p.menu)) menuBaru[app] = { ...(menuBaru[app] ?? {}), ...peta };
    setDraGrant(grantBaru);
    setDraMenu(menuBaru);
    setAsalPaket(sebelum === JSON.stringify([[...grantBaru].sort(), menuBaru])
      ? null
      : { nama: p.nama, sesudah: { grant: grantBaru, menu: menuBaru } });
    toast.success(`Paket "${p.nama}" dimasukkan ke form. Periksa dulu, baru Simpan.`);
  }

  async function simpan() {
    if (!berkas) return;
    const grantKirim = pintuDraf.filter(b => b.bisaDicentang && draGrant.includes(b.kunci)).map(b => b.kunci);

    // P9 — alasan diminta HANYA kalau wewenangnya benar-benar bergeser. Menyimpan
    // sesudah menggeser satu izin menu saja tidak ditanya: pertanyaan yang muncul pada
    // aksi harian melatih orang mengetik "-" lalu terbawa ke aksi yang penting.
    //
    // Server memeriksanya lagi di dalam transaksi, dari baris yang sudah dikunci —
    // pemeriksaan di sini untuk MEMINTA, bukan untuk menjamin.
    // T17 — grant lama yang BERARTI, sama dengan yang dibandingkan server. Dengan
    // `berkas.appAccess` mentah, melepas centang mubazir terbaca "pintu ditutup" dan
    // menuntut alasan untuk pintu yang tidak bergerak.
    const grantLamaBerarti = grantYangBerarti(berkas.user.role, berkas.appAccess);
    const grantLama = [...grantLamaBerarti].sort().join(',');
    const grantBaru = [...grantKirim].sort().join(',');
    const grantBergeser = grantLama !== grantBaru;

    let alasan: string | null = null;
    // A7 — hanya berarti kalau peran benar-benar bergeser; dialog grant tidak
    // menawarkannya, dan server pun mengabaikannya di cabang itu.
    let putusSesi = false;
    if (peranBerubah) {
      // Ditanyakan di sini, bukan saat dropdown-nya digeser: selama belum Simpan,
      // pilihannya masih bisa dibatalkan. Inilah titik yang tidak bisa ditarik balik.
      const jumlahPerkecualian = berkas.menu.reduce((a, m) => a + Object.keys(m.orang).length, 0);
      const jawab = await konfirmasiUbahPeran({
        username: berkas.user.username,
        dari: berkas.user.role, ke: draRole,
        jumlahPerkecualian,
        probationAktif: berkas.masaPercobaan,
        stat: statKuota.find(s => s.role === draRole),
      });
      if (jawab === null) return;
      alasan = jawab.alasan;
      putusSesi = jawab.centang;
    } else if (grantBergeser) {
      const dibuka = grantKirim.filter(k => !grantLamaBerarti.includes(k));
      const ditutup = grantLamaBerarti.filter(k => !grantKirim.includes(k));
      const nama = (k: string) => pintuDraf.find(b => b.kunci === k)?.label ?? k;
      alasan = await promptDialog({
        title: 'Simpan perubahan akses?',
        message: [
          dibuka.length ? `Dibuka: ${dibuka.map(nama).join(', ')}.` : '',
          ditutup.length ? `Ditutup: ${ditutup.map(nama).join(', ')}. Pengaturan menu khusus di modul itu ikut dihapus.` : '',
          alasanSiap ? 'Alasannya sudah diisi dari permintaan yang bersangkutan.' : '',
        ].filter(Boolean).join('\n\n'),
        label: 'Alasan',
        placeholder: 'Contoh: ditugaskan membantu Bendahara sampai akhir tahun',
        confirmLabel: 'Simpan',
        variant: 'primary',
        // P4/§12 P9 — persetujuan permintaan TIDAK ditanya alasannya lagi: kalimatnya
        // sudah ditulis pemohon. Yang dilepas keharusan MENGARANG, bukan kesempatan
        // melihat pintu mana yang akan dibuka & ditutup — satu simpanan bisa membawa
        // perubahan lain yang tidak diminta pemohon, dan itu harus tetap terbaca.
        nilaiAwal: alasanSiap ?? undefined,
      });
      if (alasan === null) return;
    }

    setSibuk(true);
    const j = await fetchJson('/api/admin/pusat-akses', {
      method: 'PUT',
      body: JSON.stringify({
        user_id: berkas.user.id,
        role: draRole,
        role_awal: berkas.user.role,
        putus_sesi: putusSesi,
        pasang_lagi_menu: peranBerubah && pasangLagi,
        app_access: grantKirim,
        // Disaring dengan fungsi yang SAMA dengan yang dipakai server sesudah
        // menyimpan grant-nya. Layar yang menyaring dengan aturannya sendiri cepat
        // atau lambat mengirim tenggat untuk modul yang tidak jadi diberikan.
        berjangka: Object.fromEntries(
          jangkaYangBerarti(grantKirim, draJangka).map(b => [b.appKey, { berakhir: b.berakhir, alasan: b.alasan }]),
        ),
        menu: peranBerubah ? {} : draMenu,
        versi: Object.fromEntries(berkas.menu.map(m => [m.appKey, m.versi])),
        // Draf mentah dibandingkan dengan draf mentah — dua sisi yang disaring beda cara
        // akan menghitung pintu yang terbuka karena PERAN sebagai suntingan.
        asal_paket: asalPaket
          ? { nama: asalPaket.nama, diubah: hitungSuntinganPaket(asalPaket.sesudah, { grant: draGrant, menu: draMenu }) }
          : null,
        ...(alasan ? { alasan } : {}),
      }),
    }) as {
      ok: boolean; message?: string; code?: string;
      data?: { izinDihapus: number; izinDipasangLagi?: number; permintaanDisetujui: { appKey: string }[] };
    };
    setSibuk(false);
    if (!j.ok) {
      toast.error(j.message ?? 'Gagal menyimpan.');
      if (j.code === 'BERUBAH' || j.code === 'PERAN_BERUBAH') void muatBerkas(berkas.user.id);
      return;
    }
    const terjawab = j.data?.permintaanDisetujui ?? [];
    toast.success('Tersimpan.'
      + (j.data?.izinDihapus ? ` ${j.data.izinDihapus} pengaturan menu khusus ikut dihapus.` : '')
      + (j.data?.izinDipasangLagi ? ` ${j.data.izinDipasangLagi} dipasang lagi untuk peran baru.` : '')
      // Disebutkan, bukan didiamkan: permintaan yang ikut tertutup mengirim notifikasi
      // ke orangnya, dan admin harus tahu apa yang barusan ia kabarkan atas namanya.
      + (terjawab.length ? ` ${terjawab.length} permintaan terjawab (${terjawab.map(q => labelModul(q.appKey)).join(', ')}).` : ''));
    setAlasanSiap(null);
    // Angka kuota di dropdown ikut bergeser begitu perannya benar-benar berubah.
    if (peranBerubah) segarkanStatKuota();
    const garisTerbuka = garis !== null;
    await muatBerkas(berkas.user.id);
    // Garis waktu yang sedang terbuka ikut disegarkan — kalau tidak, ia menampilkan
    // keadaan sebelum perubahan yang barusan disimpan, tepat di sebelah hasilnya.
    if (garisTerbuka) await muatGaris(berkas.user.id);
    await muatDaftar();
    // Antreannya ikut disegarkan — kalau tidak, baris yang barusan terjawab masih
    // berbunyi "menunggu" tepat di sebelah hasil yang menjawabnya.
    await muatAntrean();
  }

  async function aksiAkun(action: string, extra: Record<string, unknown> = {}) {
    if (!berkas) return;
    setSibuk(true);
    const j = await fetchJson('/api/admin/users', {
      method: 'PATCH', body: JSON.stringify({ id: berkas.user.id, action, ...extra }),
    }) as { ok: boolean; message?: string };
    setSibuk(false);
    if (!j.ok) { toast.error(j.message ?? 'Gagal.'); return; }
    toast.success(j.message ?? 'Berhasil.');
    await muatBerkas(berkas.user.id);
    await muatDaftar();
  }

  async function hapus(mode: 'arsip' | 'permanen') {
    if (!berkas) return;
    const u = berkas.user;
    let alasanHapus = '';
    if (mode === 'permanen') {
      // Angkanya DIHITUNG, bukan diperingatkan secara umum (§5.5). Nol adalah jawaban
      // yang paling sering, dan justru itu yang membuatnya berguna: ketika ia bukan
      // nol, orangnya berhenti.
      setSibuk(true);
      const j = await fetchJson(`/api/admin/pusat-akses?userId=${u.id}&jejak=1`) as { ok: boolean; data?: Jejak };
      setSibuk(false);
      const jj = j.data;
      // Diringkas per modul, bukan per `tabel.kolom`: 20 baris nama kolom membuat dialognya
      // lebih panjang dari layar dan tombolnya terdorong ke bawah, padahal yang perlu
      // diputuskan cuma modul mana yang kehilangan penulisnya.
      const rincian = jj && jj.totalKehilangan > 0
        ? `\n\n${jj.totalKehilangan.toLocaleString('id-ID')} baris akan kehilangan pemiliknya:\n`
          + teksPerModul(jj.kehilanganPemilik)
        : '\n\nTidak ada data yang kehilangan pemiliknya.';
      const ikut = jj && jj.totalTerhapus > 0
        ? `\n\n${jj.totalTerhapus.toLocaleString('id-ID')} baris IKUT TERHAPUS bersama akunnya: `
          + teksPerModul(jj.ikutTerhapus)
        : '';
      const ya = await confirmDialog({
        title: `Hapus permanen ${u.username}?`,
        message: `Akunnya dihapus dari basis data dan tidak bisa dikembalikan.${rincian}${ikut}`
          + '\n\nKalau orangnya hanya pindah atau berhenti, pilih Arsipkan. Riwayatnya tetap tersimpan.',
        confirmLabel: 'Hapus permanen',
        variant: 'danger',
      });
      if (!ya) return;
      // P9 — hapus permanen satu-satunya aksi di layar ini yang tidak bisa ditarik
      // balik. Ditanyakan SESUDAH angka jejaknya terlihat, bukan sebelum: alasan yang
      // diketik tanpa tahu 247 baris akan kehilangan pemiliknya bukan alasan.
      const sebab = await promptDialog({
        title: `Alasan menghapus ${u.username}`,
        message: 'Alasan ini tercatat di Jejak Audit dan menjadi satu-satunya catatan yang tersisa setelah akunnya dihapus.',
        label: 'Alasan',
        placeholder: 'Contoh: akun uji yang dibuat 2 Sep, belum pernah dipakai',
        confirmLabel: 'Hapus permanen',
        variant: 'danger',
      });
      if (sebab === null) return;
      alasanHapus = sebab;
    } else {
      const ya = await confirmDialog({
        title: `Arsipkan ${u.username}?`,
        message: 'Akunnya dinonaktifkan permanen dan sesinya dihentikan sekarang juga. '
          + 'Catatan tentang siapa menyimpan apa tetap utuh. Data pribadinya disamarkan otomatis setelah 5 tahun.',
        confirmLabel: 'Arsipkan',
        variant: 'warning',
      });
      if (!ya) return;
    }
    setSibuk(true);
    // Alasannya lewat BADAN, bukan query string: teks bebas di URL berakhir di log
    // akses Nginx dan riwayat peramban, dan yang ditulis di sini kadang menyebut nama
    // orang atau sebab pemberhentiannya.
    const j = await fetchJson(`/api/admin/pusat-akses?id=${u.id}&mode=${mode}`, {
      method: 'DELETE', body: JSON.stringify({ alasan: alasanHapus || 'diarsipkan dari Pusat Akses' }),
    }) as { ok: boolean; message?: string };
    setSibuk(false);
    if (!j.ok) { toast.error(j.message ?? 'Gagal.'); return; }
    toast.success(j.message ?? 'Berhasil.');
    if (mode === 'permanen') { setPilih(null); setBerkas(null); }
    else await muatBerkas(u.id);
    await muatDaftar();
  }

  const u = berkas?.user;

  return (
    <div>
      {tampilan === 'semua' && (
        <TabelOrangModul isSA modulAwal={modulTabel} onBukaOrang={id => void bukaOrang(id)} onKotor={setKotorTabel}/>
      )}

      {tampilan === 'satu' && (
      <div className="ap-pa">
      <aside className="ap-pa-kiri">
        <div className="ap-pa-cari">
          <Search size={13}/>
          <input
            className="ap-input" placeholder="Cari nama, username, email…"
            value={cari} onChange={e => setCari(e.target.value)}
          />
          {/* Registrasi publik dimatikan (INTRANET EDITION D9), jadi tombol ini
              satu-satunya jalur pembuatan akun. Ia ikut pindah ke sini bersama tab
              lama — kalau tertinggal, mematikan tab itu memutus satu-satunya pintunya. */}
          <button className="ap-pa-tambah" type="button" data-tooltip="Buat akun baru"
            aria-label="Buat akun baru" onClick={() => setBuatBuka(true)}>
            <UserPlus size={14}/>
          </button>
        </div>
        <label className="ap-pa-arsip">
          <input type="checkbox" checked={arsip} onChange={e => setArsip(e.target.checked)}/>
          Termasuk yang diarsipkan
        </label>
        <div className="ap-pa-daftar">
          {daftar.map(o => (
            <button
              key={o.id} type="button"
              className={`ap-pa-orang${pilih === o.id ? ' aktif' : ''}${o.deleted_at ? ' arsip' : ''}`}
              onClick={() => void bukaOrang(o.id)}
            >
              <div className="ap-pa-nama">{o.username}</div>
              <div className="ap-pa-meta">
                {ROLE_LABELS[o.role] ?? o.role}
                <span className={`ap-pa-titik ${o.status === 'AKTIF' ? 'ok' : 'diam'}`}/>
                {o.deleted_at ? 'DIARSIPKAN' : o.status}
                {Number(o.menu_khusus) > 0 && <span className="ap-pa-khusus">{Number(o.menu_khusus)} khusus</span>}
              </div>
            </button>
          ))}
          {daftarMuat === 'gagal' && (
            <div className="ap-pa-kosong">
              Daftar orang gagal dimuat.{' '}
              <PrimaButton variant="ghost" size="sm" onClick={() => void muatDaftar()}>Coba lagi</PrimaButton>
            </div>
          )}
          {daftarMuat === 'memuat' && daftar.length === 0 && <div className="ap-pa-kosong">Memuat daftar orang…</div>}
          {daftarMuat === 'ada' && daftar.length === 0 && <div className="ap-pa-kosong">Tidak ada yang cocok.</div>}
        </div>
        <div className="ap-pa-jumlah">{daftarMuat === 'ada' ? `${daftar.length} orang` : daftarMuat === 'memuat' ? 'memuat…' : 'gagal dimuat'}</div>
      </aside>

      <section className="ap-pa-kanan">
        {/* P4 — antrean permintaan. Ia berdiri di ATAS berkas orang, bukan di tab
            sendiri, karena keduanya satu pekerjaan: menyetujui berarti membuka berkas
            orang itu lalu menekan Simpan. Tab terpisah akan memaksa orang berpindah
            bolak-balik untuk satu keputusan. */}
        {antrean.length > 0 && (
          <div className="ap-pa-antrean">
            <button type="button" className="ap-pa-antrean-kepala"
              onClick={() => setAntreanBuka(v => !v)}>
              <Inbox size={14}/>
              <span>{antrean.length} permintaan akses menunggu</span>
              {antreanBuka ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}
            </button>
            {antreanBuka && antrean.map(q => (
              <div key={q.id} className="ap-pa-antrean-baris">
                <div className="ap-pa-antrean-isi">
                  <div className="ap-pa-antrean-judul">
                    <b>{q.username}</b>
                    <span className="ap-pa-antrean-peran">{ROLE_LABELS[q.role] ?? q.role}</span>
                    minta <b>{labelModul(q.appKey)}</b>
                  </div>
                  {/* Alasannya ditampilkan UTUH di baris antrean, bukan disembunyikan
                      di balik tombol "lihat detail": ia satu-satunya bahan keputusan
                      yang ada di layar ini, dan keputusan yang bahannya harus diklik
                      dulu akan diambil tanpa membacanya. */}
                  <div className="ap-pa-antrean-alasan">&ldquo;{q.alasan}&rdquo;</div>
                  <div className="ap-pa-antrean-umur">
                    <Hourglass size={11}/> {umurPermintaan(q.umurHari)}
                  </div>
                </div>
                <div className="ap-row" style={{ gap: 6, flexShrink: 0 }}>
                  <PrimaButton size="sm" variant="success" disabled={sibuk}
                    iconLeft={<Check size={13}/>} onClick={() => void bawaKeForm(q)}>
                    SETUJUI
                  </PrimaButton>
                  <PrimaButton size="sm" variant="danger" disabled={sibuk}
                    iconLeft={<X size={13}/>} onClick={() => void tolakPermintaan(q)}>
                    TOLAK
                  </PrimaButton>
                </div>
              </div>
            ))}
            {antreanBuka && (
              // Ditulis di layar, bukan cuma berlaku di kode: admin yang mengira
              // SETUJUI langsung memberi akses akan menutup tabnya lalu heran kenapa
              // orangnya tetap terkunci.
              <div className="ap-pa-antrean-nota">
                SETUJUI hanya mengisi form orang itu. Aksesnya baru diberikan setelah Anda menekan Simpan.
              </div>
            )}
          </div>
        )}

        {!u && (
          <div className="ap-pa-kosong-besar">
            <UserPlus size={22}/>
            <div>Pilih satu orang di sebelah kiri untuk melihat dan mengatur aksesnya.</div>
          </div>
        )}

        {u && berkas && (
          <>
            <div className="ap-pa-kepala">
              <div>
                <div className="ap-pa-judul">{u.nama_lengkap || u.username}</div>
                <div className="ap-pa-sub">{u.username} · {u.email || 'tanpa email'}</div>
              </div>
              {u.deleted_at && <span className="ap-badge badge-gray">DIARSIPKAN {tgl(u.deleted_at)}</span>}
            </div>

            <div className="ap-pa-kartu">
              <div className="ap-card ap-pa-k">
                <div className="ap-pa-k-lbl">Peran</div>
                <PilihPeran
                  className="ap-select" nilai={draRole} onGanti={setDraRole}
                  stat={statKuota} peranSekarang={u.role} disabled={sibuk}
                />
                <div className="ap-pa-k-sub">
                  {berkas.kuota.kuota === null
                    ? 'Peran ini tanpa kuota'
                    : `${berkas.kuota.terpakai}/${berkas.kuota.kuota} terpakai di peran sekarang`}
                </div>
              </div>

              <div className="ap-card ap-pa-k">
                <div className="ap-pa-k-lbl">Status</div>
                <div className="ap-pa-k-nilai">{u.status}</div>
                <PrimaButton
                  size="sm" variant={u.status === 'AKTIF' ? 'warning' : 'success'} disabled={sibuk}
                  iconLeft={<Power size={13}/>}
                  onClick={() => void aksiAkun(u.status === 'AKTIF' ? 'nonaktif' : 'aktifkan')}
                >
                  {u.status === 'AKTIF' ? 'Nonaktifkan' : 'Aktifkan'}
                </PrimaButton>
              </div>

              <div className="ap-card ap-pa-k">
                <div className="ap-pa-k-lbl">Sesi</div>
                <div className="ap-pa-k-nilai">{berkas.sesiAktif} aktif</div>
                <PrimaButton
                  size="sm" variant="ghost" disabled={sibuk || berkas.sesiAktif === 0}
                  iconLeft={<LogOut size={13}/>} onClick={() => void aksiAkun('putus-sesi')}
                >
                  Putuskan
                </PrimaButton>
              </div>

              <div className="ap-card ap-pa-k">
                <div className="ap-pa-k-lbl">Login terakhir</div>
                <div className="ap-pa-k-nilai">{tgl(u.last_login)}</div>
                <PrimaButton size="sm" variant="ghost" disabled={sibuk} iconLeft={<KeyRound size={13}/>}
                  onClick={() => void resetSandi(berkas.user.id, berkas.user.username, setSibuk)}>
                  Reset sandi
                </PrimaButton>
              </div>
            </div>

            <PromosiBaris
              user={u} terkunci={berkas.promosiTerkunci} percobaan={berkas.masaPercobaan}
              sibuk={sibuk} onSelesai={() => void muatBerkas(u.id)}
            />

            {peranBerubah && (() => {
              // W9 — sebut tiap perkecualian yang akan hilang beserta nasibnya di peran baru.
              const hilang = (berkas.menu ?? []).flatMap(m => Object.entries(m.orang).map(([k, v]) => {
                const label = m.menus.find(x => x.key === k)?.label ?? k;
                const baru = bawaanBaru[m.appKey]?.[k];
                return { kunci: `${m.appKey}:${k}`, teks: `${m.label} · ${label}: ${LABEL_IZIN[v]}`, baru, sama: baru === v };
              }));
              return (
                <div className="ap-sk-ingat">
                  <ShieldAlert size={14}/>
                  <span>
                    Peran akan diubah {ROLE_LABELS[u.role] ?? u.role} → {ROLE_LABELS[draRole] ?? draRole}.
                    {hilang.length === 0
                      ? ' Orang ini tidak punya pengaturan menu khusus.'
                      : <> Pengaturan menu khusus berlaku untuk jabatan lama, jadi ikut dihapus:
                        <ul className="ap-pa-hilang">
                          {hilang.map(h => (
                            <li key={h.kunci}>{h.teks}{h.baru ? <> → peran baru: <b>{LABEL_IZIN[h.baru]}</b>{h.sama ? ' (sudah sama)' : ''}</> : null}</li>
                          ))}
                        </ul>
                        <label className="ap-pa-arsip" style={{ marginTop: 6 }}>
                          <input type="checkbox" checked={pasangLagi} onChange={e => setPasangLagi(e.target.checked)}/>
                          Pasang lagi sesudah ganti peran (hanya yang masih berbeda dari bawaan peran baru)
                        </label>
                      </>}
                  </span>
                </div>
              );
            })()}

            <div className="ap-pa-baris-judul">
              <div className="ap-section-title" style={{ margin: 0, border: 'none', padding: 0 }}>AKSES MODUL</div>
              <div className="ap-row" style={{ gap: 8 }}>
                {paket.length > 0 && (
                  <select
                    className="ap-select" value="" disabled={sibuk}
                    onChange={e => { const p = paket.find(x => x.nama === e.target.value); if (p) void terapkanPaket(p); }}
                  >
                    <option value="">Terapkan paket…</option>
                    {paket.map(p => <option key={p.nama} value={p.nama}>{p.nama}</option>)}
                  </select>
                )}
                {/* Paket disusun DARI orang yang sudah benar, bukan dari formulir
                    kosong: yang tahu isi paket "Bendahara Pengeluaran" adalah orang
                    yang baru saja menyiapkan bendahara pengeluaran, dan ia sedang
                    melihat jawabannya di layar. */}
                <PrimaButton size="sm" variant="ghost" disabled={sibuk}
                  iconLeft={<PackagePlus size={13}/>} onClick={() => setPaketBuka(true)}>
                  Kelola paket
                </PrimaButton>
              </div>
            </div>

            {mubazirDraf.length > 0 && (
              <div className="ap-pa-catatan">
                <PackageOpen size={13}/>
                <span style={{ flex: 1 }}>
                  {mubazirDraf.length} pemberian akses tidak menambah apa-apa:{' '}
                  <b>{mubazirDraf.map(k => pintuDraf.find(b => b.kunci === k)?.label ?? k).join(', ')}</b>.
                  {' '}Akses itu sudah didapat dari perannya, jadi melepas centangnya tidak menutup akses apa pun.
                </span>
                <PrimaButton variant="ghost" size="sm" disabled={sibuk}
                  onClick={() => setDraGrant(g => g.filter(k => !mubazirDraf.includes(k)))}>
                  Lepas centangnya
                </PrimaButton>
              </div>
            )}

            {asalPaket && (
              <div className="ap-pa-catatan"><PackageOpen size={13}/> Form diisi dari paket <b>{asalPaket.nama}</b>. Belum tersimpan.</div>
            )}

            <div className="ap-pa-saring" role="group" aria-label="Saring modul">
              <button type="button" className={`ap-tom-modul${saring === 'semua' ? ' aktif' : ''}`} onClick={() => setSaring('semua')}>
                Semua modul
              </button>
              <button type="button" className={`ap-tom-modul${saring === 'beda' ? ' aktif' : ''}`} onClick={() => setSaring('beda')}>
                Yang berbeda dari perannya ({pintuBerbeda.length})
              </button>
            </div>
            {saring === 'beda' && pintuBerbeda.length === 0 && (
              <div className="ap-pa-catatan"><Info size={13}/> Orang ini sepenuhnya mengikuti perannya. Tidak ada modul yang diberikan khusus dan tidak ada menu yang diatur khusus.</div>
            )}

            <div className="ap-pa-pintu">
              {(saring === 'beda' ? pintuBerbeda : pintuDraf).map(b => {
                const blok = berkas.menu.find(m => m.appKey === b.kunci);
                // Ringkasan modul SELALU tampil dan menu yang diatur khusus selalu dijabarkan (W7); yang
                // ikut peran dilipat — lima baris "Ikut peran: Lihat" menenggelamkan satu yang berbeda.
                const lengkap = buka[b.kunci] ?? false;
                return (
                  <div key={b.kunci} className={`ap-pa-row${b.terbuka ? ' buka' : ''}`}>
                    <label className="ap-pa-cek">
                      <input
                        type="checkbox" disabled={!b.bisaDicentang || sibuk}
                        checked={b.bisaDicentang ? draGrant.includes(b.kunci) : b.terbuka}
                        onChange={e => geserGrant(b.kunci, e.target.checked)}
                      />
                    </label>
                    <div className="ap-pa-row-isi">
                      <div className="ap-pa-row-nama">{b.label}</div>
                      <div className="ap-pa-row-sebab">{b.sebab}</div>
                      {/* P2 — tenggat HANYA untuk modul yang benar-benar diberikan per
                          orang. Menawarkannya pada baris yang terbuka karena PERAN akan
                          memasang tanggal yang tidak menutup apa pun saat lewat: pintu
                          itu tidak digerakkan `app_access`. Janji yang tidak ditepati
                          sistem lebih buruk daripada tidak ditawarkan. */}
                      {b.bisaDicentang && draGrant.includes(b.kunci) && (() => {
                        const j = draJangka[b.kunci];
                        const adaTgl = Boolean(j?.berakhir);
                        const bukaForm = jangkaBuka[b.kunci];
                        return (
                          <div className="ap-pa-jangka">
                            {adaTgl && !bukaForm && (
                              <span className={`ap-pa-jangka-teks${perluPerhatian(j.berakhir, hariIni) ? ' mepet' : ''}`}>
                                <CalendarClock size={12}/> {labelJangka(j.berakhir, hariIni)}
                              </span>
                            )}
                            {!bukaForm && (
                              <PrimaButton size="sm" variant="ghost" disabled={sibuk}
                                iconLeft={<CalendarClock size={12}/>}
                                onClick={() => setJangkaBuka(p => ({ ...p, [b.kunci]: true }))}>
                                {adaTgl ? 'UBAH BATAS' : 'BERI BATAS WAKTU'}
                              </PrimaButton>
                            )}
                            {adaTgl && !bukaForm && (
                              <PrimaButton size="sm" variant="ghost" disabled={sibuk}
                                onClick={() => lepasJangka(b.kunci)}>JADIKAN TETAP</PrimaButton>
                            )}
                            {bukaForm && (
                              <div className="ap-pa-jangka-form">
                                <label className="ap-sk-lbl">Berlaku sampai</label>
                                <input className="ap-input" type="date" value={j?.berakhir ?? ''}
                                  onChange={e => geserJangka(b.kunci, { berakhir: e.target.value })}/>
                                <label className="ap-sk-lbl">Alasan peminjaman</label>
                                <input className="ap-input" type="text" maxLength={255}
                                  placeholder="Contoh: pengganti Bu Sari selama cuti melahirkan"
                                  value={j?.alasan ?? ''}
                                  onChange={e => geserJangka(b.kunci, { alasan: e.target.value })}/>
                                {/* Disebut di layar, bukan cuma di kode: orang yang tahu
                                    pengingatnya berbunyi H-3 tidak perlu meminta jangka
                                    yang kepanjangan-panjangan "supaya aman". */}
                                <div className="ap-pa-jangka-nota">
                                  Dicabut otomatis pada hari setelah tanggal itu. Anda dan pemegangnya
                                  diingatkan {HARI_PERINGATAN} hari sebelumnya.
                                </div>
                                <div className="ap-row" style={{ gap: 6 }}>
                                  <PrimaButton size="sm" variant="primary"
                                    onClick={() => setJangkaBuka(p => ({ ...p, [b.kunci]: false }))}>SELESAI</PrimaButton>
                                  <PrimaButton size="sm" variant="ghost"
                                    onClick={() => lepasJangka(b.kunci)}>LEPAS BATAS</PrimaButton>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                    {b.punyaMenu && b.terbuka && blok && (
                      <button className="ap-btn ap-btn-cyan" type="button" aria-expanded={lengkap}
                        onClick={() => setBuka(p => ({ ...p, [b.kunci]: !(p[b.kunci] ?? false) }))}>
                        {lengkap ? <ChevronDown size={12}/> : <ChevronRight size={12}/>}
                        {lengkap ? 'TUTUP RINCIAN' : `ATUR ${blok.menus.length} MENU`}
                        {Object.keys(draMenu[b.kunci] ?? {}).length > 0 && ` · ${Object.keys(draMenu[b.kunci] ?? {}).length} KHUSUS`}
                      </button>
                    )}
                    {b.punyaMenu && b.terbuka && blok && (() => {
                      // W7 — efektif DRAF: perkecualian di layar, kalau tidak ada = bawaan peran.
                      const draf = draMenu[b.kunci] ?? {};
                      const efektif = Object.fromEntries(blok.menus.map(m => [m.key, draf[m.key] ?? blok.bawaanPeran[m.key] ?? 'LIHAT'])) as Record<string, Izin>;
                      const tugas = aplikasiMenu(b.kunci)?.tugas ?? [];
                      const dijabarkan = menuDijabarkan(blok.menus, draf, blok.orang, lengkap);
                      const terlipat = blok.menus.length - dijabarkan.length;
                      return (
                      <div className="ap-pa-menu">
                        {peranBerubah && (
                          <div className="ap-pa-catatan"><Info size={13}/> Dikunci sampai perubahan peran tersimpan.</div>
                        )}
                        <div className="ap-pa-menu-ringkas">
                          <span>
                            {ringkasIzin(blok.menus, efektif, draf)}
                            <button type="button" className="ap-pa-tautan" style={{ marginLeft: 10 }}
                              onClick={() => void gantiTampilan('semua', b.kunci)}>
                              Bandingkan di tabel <ArrowRight size={11}/>
                            </button>
                          </span>
                          {tugas.length > 0 && (
                            <select className="ap-select" value="" disabled={peranBerubah || sibuk} aria-label={`Pasang tugas ${b.label}`}
                              onChange={e => {
                                const t = tugas.find(x => x.nama === e.target.value);
                                if (!t) return;
                                const isi = pasangTugas(b.kunci, draRole, t, blok.menus, blok.bawaanPeran);
                                setDraMenu(prev => ({ ...prev, [b.kunci]: khususUntukDisimpan(isi, blok.bawaanPeran) }));
                              }}>
                              <option value="">Pasang tugas…</option>
                              {tugas.map(t => <option key={t.nama} value={t.nama}>{t.nama}: {t.keterangan}</option>)}
                            </select>
                          )}
                        </div>
                        {dijabarkan.map(m => {
                          const nilai: '' | Izin = (draf[m.key] as Izin | undefined) ?? '';
                          const bawaan = blok.bawaanPeran[m.key] ?? 'LIHAT';
                          const sah = pilihanSah(b.kunci, m.key, draRole);
                          return (
                            <div key={m.key} className="ap-pa-menu-row">
                              <div className="ap-pa-menu-nama">
                                {m.label}
                                {m.bacaSaja && <span className="ap-badge badge-gray">BACA SAJA</span>}
                              </div>
                              {/* Segmen, bukan dropdown: hasilnya terbaca tanpa dibuka. Pilihan yang akan
                                  diturunkan paksa untuk peran ini tidak ditawarkan (pilihanSah). */}
                              <div className="ap-pa-seg" role="group" aria-label={`Izin ${m.label}`}>
                                <button type="button" className={nilai === '' ? 'aktif' : ''} disabled={peranBerubah || sibuk}
                                  onClick={() => geserMenu(b.kunci, m.key, '')}>
                                  Ikut peran: {LABEL_IZIN[bawaan]}
                                </button>
                                {/* Nilai yang sama dengan bawaan tidak diberi tombol sendiri: memilihnya = "Ikut peran". */}
                                {sah.filter(v => v !== bawaan).map(v => (
                                  <button key={v} type="button" className={`${nilai === v ? 'aktif ' : ''}${v.toLowerCase()}`}
                                    disabled={peranBerubah || sibuk} onClick={() => geserMenu(b.kunci, m.key, v)}>
                                    {LABEL_IZIN[v]}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                        {terlipat > 0 && (
                          <button type="button" className="ap-pa-menu-lain" onClick={() => setBuka(p => ({ ...p, [b.kunci]: true }))}>
                            <ChevronRight size={11}/> {terlipat} menu {dijabarkan.length ? 'lain ' : ''}ikut peran
                          </button>
                        )}
                      </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>

            {/* W1 — wewenang yang melekat pada PERAN, di luar izin menu. Tidak bisa diatur di sini:
                daftarnya ditulis di kode (lib/akses/wewenang-khusus.ts). */}
            {berkas.wewenang.length > 0 && (
              <div className="ap-pa-wewenang">
                <div className="ap-section-title" style={{ margin: 0, border: 'none', padding: 0 }}>WEWENANG KHUSUS</div>
                <div className="ap-pa-wewenang-sebab">
                  Karena perannya {ROLE_LABELS[u.role] ?? u.role}, orang ini juga boleh:
                  {draRole !== u.role && ' (berdasarkan peran yang tersimpan. Daftar untuk peran baru muncul setelah disimpan)'}
                </div>
                <ul>
                  {berkas.wewenang.map(w => (
                    <li key={w.kunci} className={w.berlaku ? '' : 'mati'}>
                      <ShieldCheck size={12} style={{ flexShrink: 0 }}/>
                      <span><b>{w.modul}</b> · {w.aksi}{!w.berlaku && ' (berlaku kalau aksesnya ke modul ini dibuka)'}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="ap-pa-garis">
              <div className="ap-pa-baris-judul">
                <div className="ap-section-title" style={{ margin: 0, border: 'none', padding: 0 }}>GARIS WAKTU</div>
                <PrimaButton size="sm" variant="ghost" disabled={sibuk}
                  iconLeft={<History size={13}/>} onClick={() => void muatGaris(u.id)}>
                  {garis === null ? 'Tampilkan' : 'Muat ulang'}
                </PrimaButton>
              </div>

              {garis !== null && (
                <>
                  {/* WAJIB tertulis, bukan disimpulkan sendiri: `audit_log` dipangkas
                      cron retensi, jadi garis waktunya PUNYA UJUNG. Layar yang diam
                      soal itu membiarkan orang membaca "tidak ada catatan" dari
                      "catatannya sudah dibuang" — dan itu kesimpulan yang salah tepat
                      pada pertanyaan yang paling penting. */}
                  <div className="ap-pa-catatan">
                    <Info size={13}/>
                    Jejak perubahan akses yang lebih tua dari {garisBulan % 12 === 0 ? `${garisBulan / 12} tahun` : `${garisBulan} bulan`} dihapus otomatis. Jadi kalau tidak ada catatan sebelum itu, belum tentu tidak pernah ada perubahan.
                  </div>

                  {garis.length === 0 ? (
                    <div className="ap-sk-kosong" style={{ padding: '10px 2px' }}>
                      Belum ada perubahan akses yang tercatat untuk orang ini.
                    </div>
                  ) : (
                    <ol className="ap-pa-peristiwa">
                      {garis.map(g2 => (
                        <li key={g2.id}>
                          <span className={`ap-badge ${JENIS_BADGE[g2.jenis] ?? 'badge-gray'}`}>{g2.jenis}</span>
                          <div className="ap-pa-peristiwa-isi">
                            <div className="ap-pa-peristiwa-teks">{g2.detail ?? '—'}</div>
                            <div className="ap-pa-peristiwa-kaki">
                              {waktuLengkap(g2.waktu)} · oleh {g2.pelaku ?? 'sistem'}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </>
              )}
            </div>

            <div className="ap-pa-kaki">
              <div className="ap-row" style={{ gap: 8 }}>
                <PrimaButton variant="warning" size="sm" disabled={sibuk || Boolean(u.deleted_at)}
                  iconLeft={<Archive size={13}/>} onClick={() => void hapus('arsip')}>
                  Arsipkan
                </PrimaButton>
                <PrimaButton variant="danger" size="sm" disabled={sibuk}
                  iconLeft={<Trash2 size={13}/>} onClick={() => void hapus('permanen')}>
                  Hapus permanen
                </PrimaButton>
              </div>
              <div className="ap-row" style={{ gap: 8 }}>
                {berubah && <span className="ap-pa-belum">Belum tersimpan</span>}
                <PrimaButton variant="ghost" size="sm" disabled={sibuk || !berubah}
                  iconLeft={<RotateCcw size={13}/>} onClick={() => void muatBerkas(u.id)}>
                  Batalkan
                </PrimaButton>
                <PrimaButton variant="primary" disabled={sibuk || !berubah}
                  iconLeft={<Save size={14}/>} onClick={() => void simpan()}>
                  Simpan
                </PrimaButton>
              </div>
            </div>
          </>
        )}
      </section>
      </div>
      )}

      {paketBuka && berkas && (
        <KelolaPaket
          paket={paket}
          calon={{
            app_access: pintuDraf.filter(b => b.bisaDicentang && draGrant.includes(b.kunci)).map(b => b.kunci),
            menu: Object.fromEntries(Object.entries(draMenu).filter(([, v]) => Object.keys(v).length > 0)),
          }}
          onTutup={() => setPaketBuka(false)}
          onBerubah={async () => { await muatPaket(); }}
        />
      )}

      {buatBuka && (
        <BuatAkun
          onTutup={() => setBuatBuka(false)}
          onJadi={async (id) => { setBuatBuka(false); await muatDaftar(); if (id) await bukaOrang(id); }}
        />
      )}
    </div>
  );
}

/**
 * Kunci promosi & masa percobaan — dua keadaan yang cuma berlaku pada segelintir orang,
 * jadi barisnya SEMBUNYI selama tidak berlaku. Tombolnya ikut pindah dari tab lama;
 * meninggalkannya di sana berarti mematikan tab itu ikut membuang satu-satunya tombol
 * Buka Kunci yang ada.
 */
function PromosiBaris(
  { user, terkunci, percobaan, sibuk, onSelesai }:
  {
    user: BerkasOrang['user']; terkunci: boolean; percobaan: boolean;
    sibuk: boolean; onSelesai: () => void;
  },
) {
  const [kerja, setKerja] = useState(false);
  // "Masih berlaku atau tidak" DIJAWAB SERVER (`berkasOrang`). Membandingkan stempel DB
  // dengan jam peramban salah begitu jamnya meleset, dan menghitungnya saat render
  // adalah fungsi tak murni yang hasilnya bisa berganti sendiri di antara dua render.
  if (!terkunci && !percobaan) return null;

  async function tembak(jalur: 'unlock-promotion' | 'revoke-probation', kabar: string) {
    setKerja(true);
    const j = await fetchJson(`/api/admin/users/${user.id}/${jalur}`, { method: 'POST' }) as { ok: boolean; message?: string };
    setKerja(false);
    if (!j.ok) { toast.error(j.message ?? 'Gagal.'); return; }
    toast.success(j.message ?? kabar);
    onSelesai();
  }

  return (
    <div className="ap-sk-ingat">
      <Unlock size={14}/>
      <div className="ap-row" style={{ gap: 10 }}>
        {terkunci && (
          <>
            <span>Permintaan naik peran dikunci sampai {tgl(user.promotion_locked_until)}.</span>
            <PrimaButton size="sm" variant="ghost" disabled={sibuk || kerja}
              onClick={() => void tembak('unlock-promotion', 'Kunci dibuka.')}>Buka kunci</PrimaButton>
          </>
        )}
        {percobaan && (
          <>
            <span>Masa percobaan berjalan sampai {tgl(user.probationary_until)} (naik dari {ROLE_LABELS[user.probationary_from_role ?? ''] ?? user.probationary_from_role}).</span>
            <PrimaButton size="sm" variant="warning" disabled={sibuk || kerja}
              onClick={() => void tembak('revoke-probation', 'Masa percobaan dicabut.')}>Cabut, kembalikan peran lama</PrimaButton>
          </>
        )}
      </div>
    </div>
  );
}


/**
 * Menyusun & membuang paket. Sengaja SEDERHANA: paket bukan ikatan hidup, jadi ia tidak
 * butuh riwayat, versi, atau layar tersendiri — menyunting satu paket TIDAK mengubah
 * wewenang siapa pun yang sudah terlanjur memakainya (§12 P1). Ia titik awal, dan
 * seluruh nilainya ada pada 90% pekerjaan yang tidak perlu diketik ulang tiap orang.
 */
function KelolaPaket(
  { paket, calon, onTutup, onBerubah }:
  {
    paket: Paket[];
    calon: { app_access: string[]; menu: Record<string, Record<string, Izin>> };
    onTutup: () => void;
    onBerubah: () => Promise<void>;
  },
) {
  const [nama, setNama] = useState('');
  const [ket, setKet]   = useState('');
  const [kerja, setKerja] = useState(false);
  const jumlahMenu = Object.values(calon.menu).reduce((a, v) => a + Object.keys(v).length, 0);
  const kosong = calon.app_access.length === 0 && jumlahMenu === 0;

  async function kirim(body: Record<string, unknown>, kabar: string) {
    setKerja(true);
    const j = await fetchJson('/api/admin/pusat-akses', { method: 'POST', body: JSON.stringify(body) }) as { ok: boolean; message?: string };
    setKerja(false);
    if (!j.ok) { toast.error(j.message ?? 'Gagal.'); return; }
    toast.success(kabar);
    await onBerubah();
  }

  return (
    <div className="ap-modal-bg" onClick={onTutup}>
      <div className="ap-modal-box" onClick={e => e.stopPropagation()}>
        <div className="ap-modal-title">
          <PackageOpen size={14}/> PAKET AKSES
          <button className="ap-pa-tutup" type="button" aria-label="Tutup" onClick={onTutup}><X size={14}/></button>
        </div>

        <div className="ap-pa-catatan" style={{ marginBottom: 12 }}>
          <Info size={13}/>
          Paket menyimpan salinan pengaturan akses akun ini, supaya bisa dipakai lagi untuk
          akun lain. Mengubah paket tidak mengubah akses akun yang sudah memakainya.
        </div>

        <div className="ap-pa-form">
          <label className="ap-sk-lbl">Simpan pengaturan akun ini sebagai paket</label>
          <input className="ap-input" value={nama} onChange={e => setNama(e.target.value)}
            placeholder="Contoh: Bendahara Pengeluaran"/>
          <input className="ap-input" value={ket} onChange={e => setKet(e.target.value)}
            placeholder="Keterangan singkat (opsional)"/>
          <div className="ap-pa-k-sub">
            {kosong
              ? 'Akun ini belum punya akses tambahan. Aksesnya masih bawaan dari peran akunnya, jadi belum ada yang bisa disimpan sebagai paket.'
              : `Yang disimpan: ${calon.app_access.length} akses modul dan ${jumlahMenu} pengaturan menu. Peran tidak ikut disimpan.`}
          </div>
          <PrimaButton size="sm" variant="primary" disabled={kerja || kosong || !nama.trim()}
            onClick={() => void kirim(
              { aksi: 'simpan-paket', paket: { nama: nama.trim(), keterangan: ket.trim(), app_access: calon.app_access, menu: calon.menu } },
              `Paket "${nama.trim()}" disimpan.`,
            )}>
            Simpan paket
          </PrimaButton>
        </div>

        {paket.length > 0 && (
          <>
            <div className="ap-sk-lbl" style={{ marginTop: 16 }}>Paket yang ada</div>
            <div className="ap-pa-pintu" style={{ marginTop: 8 }}>
              {paket.map(p => (
                <div key={p.nama} className="ap-pa-row">
                  <div className="ap-pa-row-isi" style={{ gridColumn: '1 / 3' }}>
                    <div className="ap-pa-row-nama">{p.nama}</div>
                    <div className="ap-pa-row-sebab">
                      {p.keterangan || `${p.app_access.length} modul`}
                    </div>
                  </div>
                  <PrimaButton size="sm" variant="danger" disabled={kerja}
                    onClick={async () => {
                      if (!(await confirmDialog({
                        title: `Hapus paket "${p.nama}"?`,
                        message: 'Akses orang yang sudah memakai paket ini tidak ikut berubah. Paket hanya dipakai untuk mengisi pengaturan awal.',
                        confirmLabel: 'Hapus paket',
                      }))) return;
                      await kirim({ aksi: 'hapus-paket', nama: p.nama }, `Paket "${p.nama}" dihapus.`);
                    }}>
                    Hapus
                  </PrimaButton>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function BuatAkun({ onTutup, onJadi }: { onTutup: () => void; onJadi: (id: number) => void | Promise<void> }) {
  const [username, setU] = useState('');
  const [email, setE]    = useState('');
  const [nama, setN]     = useState('');
  const [role, setR]     = useState('UMUM');
  const [sandi, setS]    = useState(() => sandiAcak());
  const [kerja, setKerja] = useState(false);

  async function kirim() {
    setKerja(true);
    const j = await fetchJson('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify({ username: username.trim(), email: email.trim() || undefined, password: sandi, role, nama_lengkap: nama.trim() || undefined }),
    }) as { ok: boolean; message?: string; data?: { id: number } };
    setKerja(false);
    if (!j.ok) { toast.error(j.message ?? 'Gagal membuat akun.'); return; }
    await confirmDialog({
      title: `Akun ${username} dibuat`,
      message: `Kata sandi sementara:\n\n${sandi}\n\nSalin sekarang. Kata sandi ini tidak bisa ditampilkan lagi.`,
      confirmLabel: 'Sudah saya salin', cancelLabel: 'Tutup', variant: 'primary',
    });
    await onJadi(j.data?.id ?? 0);
  }

  return (
    <div className="ap-modal-bg" onClick={onTutup}>
      <div className="ap-modal-box" onClick={e => e.stopPropagation()}>
        <div className="ap-modal-title">
          <UserPlus size={14}/> BUAT AKUN BARU
          <button className="ap-pa-tutup" type="button" aria-label="Tutup" onClick={onTutup}><X size={14}/></button>
        </div>
        <div className="ap-pa-form">
          <label className="ap-sk-lbl">Username</label>
          <input className="ap-input" value={username} onChange={e => setU(e.target.value)} placeholder="budi.s"/>
          <label className="ap-sk-lbl">Email (opsional)</label>
          <input className="ap-input" type="email" value={email} onChange={e => setE(e.target.value)} placeholder="Kosongkan kalau tidak punya"/>
          <label className="ap-sk-lbl">Nama lengkap</label>
          <input className="ap-input" value={nama} onChange={e => setN(e.target.value)} placeholder="Budi Santoso"/>
          <label className="ap-sk-lbl">Peran</label>
          <select className="ap-select" value={role} onChange={e => setR(e.target.value)}>
            {ALL_ROLES.filter(r => r !== 'SUPER_ADMIN').map(r => <option key={r} value={r}>{ROLE_LABELS[r] ?? r}</option>)}
          </select>
          {/* Kata sandi DIBUATKAN, tidak diketik admin: kata sandi yang diketik orang
              lain untuk seseorang hampir selalu jadi kata sandi yang dipakai terus. */}
          <label className="ap-sk-lbl">Kata sandi sementara</label>
          <div className="ap-row" style={{ gap: 6 }}>
            <input className="ap-input" readOnly value={sandi}/>
            <PrimaButton size="sm" variant="ghost" onClick={() => setS(sandiAcak())}>Acak ulang</PrimaButton>
          </div>
        </div>
        <div className="ap-row" style={{ marginTop: 14, justifyContent: 'flex-end', gap: 8 }}>
          <PrimaButton variant="ghost" onClick={onTutup}>Batal</PrimaButton>
          <PrimaButton variant="primary" disabled={kerja || !username.trim()} onClick={() => void kirim()}>
            Buat akun
          </PrimaButton>
        </div>
      </div>
    </div>
  );
}

/**
 * Kata sandi baru diminta lewat `prompt` peramban? Tidak — DESIGN-SYSTEM melarang kotak
 * bawaan peramban, dan kata sandi tidak boleh melewati `confirmDialog` yang teksnya
 * tampil terbaca. Jadi ia tetap di modal sendiri: fungsi ini cuma pembungkus supaya
 * tombolnya tidak menyimpan state modal di komponen utama yang sudah panjang.
 */
async function resetSandi(id: number, username: string, setSibuk: (v: boolean) => void) {
  const ya = await confirmDialog({
    title: `Reset kata sandi ${username}?`,
    message: 'Kata sandi sementara akan dibuat acak dan ditampilkan SATU KALI. '
      + 'Semua sesi orang ini ikut dihentikan, dan orang ini harus mengganti kata sandinya sendiri setelah masuk.',
    confirmLabel: 'Buat kata sandi sementara',
    variant: 'warning',
  });
  if (!ya) return;
  // Dibuat di peramban dengan `crypto.getRandomValues`, bukan diketik admin: kata sandi
  // yang diketik manusia untuk orang lain hampir selalu jadi kata sandi yang dipakai
  // terus. Ia ditampilkan sekali dan tidak disimpan di mana pun selain hash-nya.
  const sandi = sandiAcak();
  setSibuk(true);
  const j = await fetchJson('/api/admin/users', {
    method: 'PATCH', body: JSON.stringify({ id, action: 'reset-password', password: sandi }),
  }) as { ok: boolean; message?: string };
  setSibuk(false);
  if (!j.ok) { toast.error(j.message ?? 'Gagal reset kata sandi.'); return; }
  await confirmDialog({
    title: 'Kata sandi sementara',
    message: `${sandi}\n\nSalin sekarang. Kata sandi ini tidak bisa ditampilkan lagi. `
      + 'Semua sesi lama sudah dihentikan.',
    confirmLabel: 'Sudah saya salin',
    cancelLabel: 'Tutup',
    variant: 'primary',
  });
}

function sandiAcak(): string {
  const huruf = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const kecil = 'abcdefghijkmnopqrstuvwxyz';
  const angka = '23456789';
  const simbol = '!@#$%&*';
  const semua = huruf + kecil + angka + simbol;
  const n = new Uint32Array(16);
  crypto.getRandomValues(n);
  // Empat huruf pertama menjamin tiap golongan terwakili — `StrongPasswordSchema`
  // menuntut huruf besar, kecil, dan angka, dan kata sandi acak yang kebetulan tidak
  // memenuhinya akan ditolak 400 sesudah admin menekan tombol.
  const wajib = [huruf, kecil, angka, simbol].map((s, i) => s[n[i] % s.length]);
  const sisa = Array.from({ length: 12 }, (_, i) => semua[n[i + 4] % semua.length]);
  return [...wajib, ...sisa].join('');
}
