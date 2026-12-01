'use client';
// Modal item Buku Besar Aset — tiga kolom: daftar item | kartu item | tab Data item / Referensi
// harga / Bukti dukung. Desain terpilih: docs/konsep/bba/CONCEPT-bba-perencanaan.md §4.4.
// Menggantikan form tambah/edit yang dulu tertanam di buku-besar-aset-client.tsx: satu modal,
// satu tombol yang menulis Data item + referensi (L78). Bukti ditulis per aksi (§4.2).

import { useEffect, useMemo, useRef, useState } from 'react';
import { BukaFolderDrive } from './BukaFolderDrive';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, ExternalLink, Link2, Paperclip, X } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import PrimaNumberField from '@/components/ui/PrimaNumberField';
import DeleteButton from '@/components/ui/DeleteButton';
import Tip from '@/components/ui/Tip';
import { confirmDialog } from '@/components/ui/ConfirmDialog';
import { InputNominal } from '@/components/ui/input-nominal';
import SatuanCombobox from '@/components/shared/SatuanCombobox';
import { fetchJson } from '@/lib/shared/api';
import { isSafeHttpUrl, safeHref, safeFileHref } from '@/lib/shared/url';
import {
  SUMBER_REFERENSI, LABEL_SUMBER, JENIS_BUKTI, LABEL_JENIS_BUKTI, MAKS_REFERENSI, MAKS_BUKTI,
  tebakSumber, ringkasHarga, selisihAtasTertinggi, slotDariUsulan, rapikanReferensi, referensiSama,
  referensiSah, perluReferensi, kelengkapanBukti, buktiBelumLengkap,
  type ReferensiIsian, type JenisBukti, type KelengkapanBukti,
} from '@/lib/bba/referensi';
import { saranBarang, kunciNamaBarang, type BarangRingan } from '@/lib/bba/barang';
import { KotakDrive, selUntuk, type DataMenunggu, type SelBerkas } from './DriveMenunggu';
import { referensiBeku, sasaranBeku, LABEL_STATUS, type BbaStatus } from '@/lib/bba/status';
import type { BbaRow, BbaBukti, BbaDetail, BbaBarang, SasaranRencana } from '@/lib/data/buku-besar-aset';
import { JENIS_RENCANA, LABEL_JENIS, KAPAN_JENIS, LABEL_ANGGARAN, type JenisRencana } from '@/lib/bba/rencana';
import PilihBarang, { type PilihanBarang } from './PilihBarang';
import PilihSasaran from './PilihSasaran';
import PilihKategori from './PilihKategori';
import { pilihanDariBaris, katBarangBerisi, samaDenganKatBarang, kategoriSaatGantiBarang, type MasterKategoriData, type PilihanKategori, type KatBarang } from '@/lib/bba/kategori';
import KartuBarang from './KartuBarang';
import GarisTahap from './GarisTahap';
import AmbilPenawaran from './AmbilPenawaran';
import { tahapRencana, butuhSasaran, sasaranBolehDiganti } from '@/lib/bba/tahap';

export type TabItem = 'data' | 'ref' | 'bukti';
export type Warna = { card: string; text: string; sub: string; border: string; input: string; canvas: string; rowOdd: string };

const SUMBER_ANGGARAN = ['BLUD', 'APBD', 'DAK', 'LAINNYA'] as const;
// DIPROSES = token `info` (#378ADD) — DESIGN-SYSTEM, bukan warna baru.
export const STATUS_COLOR: Record<BbaStatus, string> = {
  DIRENCANAKAN: '#7C5CFC', DIPROSES: '#378ADD', REALISASI_PENUH: '#1D9E75', REALISASI_SEBAGIAN: '#BA7517', TIDAK_TEREALISASI: '#E24B4A',
};
const MONO = "'JetBrains Mono', ui-monospace, monospace";
const fmtRp = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
const fmtAngka = (n: number) => Math.round(n).toLocaleString('id-ID');
const fmtVol = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 2 });
const BERKAS_DITERIMA = '.pdf,.jpg,.jpeg,.png,.gif,.webp,.doc,.docx,.xls,.xlsx';

// ─── Lencana bersama tabel & daftar modal ─────────────────────────────────────
const WARNA_TINGKAT = { LENGKAP: '#1D9E75', SEBAGIAN: '#BA7517', KOSONG: '#E24B4A', TAUTAN_USULAN: '#7C5CFC' } as const;

export function LencanaRef({ row }: { row: BbaRow }) {
  if (row.usulan_keputusan === 'DITOLAK') return <span style={{ opacity: .6 }}>—</span>;
  const { ref } = row;
  const warna = WARNA_TINGKAT[ref.tingkat];
  const isi = ref.tingkat === 'TAUTAN_USULAN'
    ? <><Link2 size={11} style={{ display: 'inline', verticalAlign: -1, marginRight: 3 }} />{row.tautan_usulan.length} usulan</>
    : `${ref.n}/${ref.target}`;
  // Harga tanpa tautan/berkas cukup untuk didanai tapi tidak dihitung "Ref n/3" — sebutkan supaya angkanya tidak membingungkan.
  const tanpaBukti = ref.tingkat === 'TAUTAN_USULAN' ? 0 : ref.berharga - ref.n;
  return <span data-tooltip={tanpaBukti > 0 ? `${tanpaBukti} harga lagi belum bertautan/berkas — sudah cukup untuk didanai, tapi belum dihitung sebagai referensi lengkap` : undefined}
    style={{ border: `1px solid ${warna}`, color: warna, fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 20, fontFamily: MONO, whiteSpace: 'nowrap' }}>{isi}{tanpaBukti > 0 ? ` +${tanpaBukti}` : ''}</span>;
}

export function LencanaBukti({ bukti }: { bukti: KelengkapanBukti | null }) {
  if (!bukti) return <span style={{ opacity: .6 }}>—</span>;
  const warna = bukti.n >= bukti.target ? WARNA_TINGKAT.LENGKAP : bukti.n > 0 ? WARNA_TINGKAT.SEBAGIAN : WARNA_TINGKAT.KOSONG;
  return <span style={{ border: `1px solid ${warna}`, color: warna, fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 20, fontFamily: MONO }}>{bukti.n}/{bukti.target}</span>;
}

// ─── Isian Data item ──────────────────────────────────────────────────────────
// Status sengaja TIDAK di sini — satu pintu: modal Proses & Realisasi (§5.2).
type IsianItem = {
  tahun_anggaran: number; uraian: string; kode_rekening: string; kat: PilihanKategori; sumber_anggaran: string;
  vol: number; satuan: string; harga: number; penanggung_jawab: string; keterangan: string; barang: PilihanBarang;
  // Tahap D buku aset (§7.3). `sasaran` = id register terurut — labelnya di state terpisah.
  jenis_rencana: JenisRencana | ''; alasan: string; sasaran: number[];
};

const isianKosong = (tahun: number): IsianItem => ({
  tahun_anggaran: tahun, uraian: '', kode_rekening: '', kat: { kategori_id: null, jenis_kategori_id: null }, sumber_anggaran: 'BLUD',
  vol: 0, satuan: '', harga: 0, penanggung_jawab: '', keterangan: '', barang: null, jenis_rencana: '', alasan: '', sasaran: [],
});

const urutId = (xs: readonly { id: number }[]) => xs.map(x => x.id).sort((a, b) => a - b);

const isianDari = (r: BbaRow, sasaran: readonly SasaranRencana[], master: MasterKategoriData): IsianItem => ({
  tahun_anggaran: r.tahun_anggaran, uraian: r.uraian, kode_rekening: r.kode_rekening || '', kat: pilihanDariBaris(master, r),
  sumber_anggaran: r.sumber_anggaran, vol: r.vol, satuan: r.satuan || '', harga: r.harga,
  penanggung_jawab: r.penanggung_jawab || '', keterangan: r.keterangan || '',
  barang: r.barang_id ? { id: r.barang_id, nama: r.barang_nama ?? '' } : null,
  jenis_rencana: r.jenis_rencana ?? '', alasan: r.alasan ?? '', sasaran: urutId(sasaran),
});

/** Isian barang → isi body Simpan. Barang baru dibuat server di transaksi Simpan yang sama (L78). */
const bodyBarang = (p: PilihanBarang) => !p ? { barang_id: null } : 'id' in p ? { barang_id: p.id } : { barang_baru: p.baru };

type Muatan = { item: BbaRow; referensiTersimpan: number };
type Dasar = { isian: IsianItem; refs: ReferensiIsian[] };

const refBaru = (): ReferensiIsian => ({ sumber: 'LAINNYA', nama_penyedia: null, merk_tipe: null, url: null, harga: null, tgl_cek: null, file_id: null });
export const unduhBerkas = (fileId: string) => `/api/upload/download?id=${encodeURIComponent(fileId)}`;

/** SATU jalur unggah untuk referensi, bukti, & foto pendataan — berkasnya ber-context `buku_besar_aset` (aturan unduh BBA, §4.3). */
export async function unggahBerkas(file: File): Promise<{ fileId: string; filename: string } | null> {
  if (file.size > 10 * 1024 * 1024) { toast.error('Ukuran berkas maksimal 10 MB'); return null; }
  const fd = new FormData(); fd.append('file', file); fd.append('modul', 'buku_besar_aset');
  const d = await fetchJson<unknown>('/api/upload', { method: 'POST', body: fd });
  if (!d.ok) { toast.error(d.message || 'Gagal mengunggah berkas'); return null; }
  const r = d as unknown as { fileId: string; filename: string };
  return { fileId: r.fileId, filename: r.filename };
}

type Props = {
  c: Warna;
  /** Daftar kiri — dipotret saat modal dibuka. `null` = Tambah item (tanpa daftar). */
  daftar: BbaRow[] | null;
  awalId: number | null;
  tabAwal: TabItem;
  saringanAwal: 'BELUM' | 'SEMUA';
  tahun: number;
  kategori: MasterKategoriData;
  /** Izin EDIT bagian Rencana — tanpa itu modal hanya untuk membaca (pagarnya tetap di route). */
  bolehUbah: boolean;
  /** Bukti dukung dipegang Rencana ATAU Pengadaan. */
  bolehBukti: boolean;
  onTutup: () => void;
  /** Ada yang tertulis ke server (item/referensi/bukti) — tabel induk memuat ulang. */
  onTersimpan: () => void;
  /** Perubahan Drive yang menunggu (CONCEPT-bba-drive-dua-arah U2) — milik layar induk, dimuat sekali. */
  drive?: DataMenunggu | null;
  onDriveBerubah?: () => void;
};

/** `<fieldset disabled>` mematikan semua isian & tombol di dalamnya sekaligus — satu saklar, bukan satu per field. */
const FIELDSET_POLOS: React.CSSProperties = { border: 0, padding: 0, margin: 0, minWidth: 0 };

/** Kolom laporan → isian form item. Kolom yang tidak ada di form (Keputusan, Tgl Pesan) hanya bisa ditolak di sini. */
const KOLOM_FORM = new Set(['uraian', 'barang', 'jenis', 'sumber', 'vol', 'satuan', 'harga', 'alasan', 'kode_rekening']);

export default function ModalItem({ c, daftar: daftarAwal, awalId, tabAwal, saringanAwal, tahun, kategori, bolehUbah, bolehBukti, onTutup, onTersimpan, drive, onDriveBerubah }: Props) {
  const [daftar, setDaftar] = useState<BbaRow[]>(daftarAwal ?? []);
  const [belumSaatBuka] = useState(() => new Set((daftarAwal ?? []).filter(perluReferensi).map(r => r.id)));
  const [saringan, setSaringan] = useState<'BELUM' | 'SEMUA'>(saringanAwal);
  const [aktifId, setAktifId] = useState<number | null>(awalId);
  const [tab, setTab] = useState<TabItem>(tabAwal);
  const [muatan, setMuatan] = useState<Muatan | null>(null);
  const [isian, setIsian] = useState<IsianItem>(() => isianKosong(tahun));
  const [refs, setRefs] = useState<ReferensiIsian[]>([]);
  const [ambilBuka, setAmbilBuka] = useState(false);
  const [bukti, setBukti] = useState<BbaBukti[]>([]);
  const [dasar, setDasar] = useState<Dasar>(() => ({ isian: isianKosong(tahun), refs: [] }));
  const [galatMuat, setGalatMuat] = useState('');
  const [menyimpan, setMenyimpan] = useState(false);
  const [daftarBarang, setDaftarBarang] = useState<BarangRingan[]>([]);
  const [infoSasaran, setInfoSasaran] = useState<SasaranRencana[]>([]);
  /** Kategori tiap barang di Master — isian awal kategori rencana. */
  const [katBarang, setKatBarang] = useState<Map<number, KatBarang>>(new Map());
  const nomorMuat = useRef(0);

  async function muatBarang() {
    const d = await fetchJson<unknown>('/api/buku-besar-aset/barang');
    if (!d.ok) return;
    const data = (d as unknown as { data: BbaBarang[] }).data;
    setDaftarBarang(data.map(b => ({ id: b.id, nama: b.nama })));
    setKatBarang(new Map(data.map(b => [b.id, { kategori_id: b.kategori_id, jenis_kategori_id: b.jenis_kategori_id, kode_rekening: b.kode_rekening }])));
  }
  const katDari = (b: PilihanBarang | null) => (b && 'id' in b ? katBarang.get(b.id) : undefined);
  const katBarangKini = (() => { const m = katDari(isian.barang); return katBarangBerisi(m) ? m : null; })();
  const namaKategori = (id: number | null, tingkat: 'induk' | 'jenis') =>
    id == null ? null : (tingkat === 'induk' ? kategori.induk.find(x => x.id === id)?.nama : kategori.jenis.find(x => x.id === id)?.nama) ?? null;

  const modeBaru = aktifId === null;
  const memuat = !modeBaru && muatan?.item.id !== aktifId && !galatMuat;
  const item = !modeBaru && muatan?.item.id === aktifId ? muatan.item : null;
  const isUsulan = item?.origin === 'USULAN';
  // §10 butir 7 — server menolak perubahan referensi item yang sudah diproses (REFERENSI_BEKU).
  const refBeku = !!item && referensiBeku(item.status);
  const jenisBeku = !!item && sasaranBeku(item.status);
  // Aset sasaran wajib sebelum didanai untuk jenis yang menunjuk aset lama (lib/bba/tahap.ts — aturan yang sama dgn server).
  const wajibSasaran = butuhSasaran(isian.jenis_rencana || null);
  // "Ada register yang bisa dipilih" = SQL_SASARAN_TERSEDIA. Barang & jenis TERSIMPAN dibaca dari baris daftar; yang diubah di
  // form (atau rencana baru) ditanyakan ke server dengan aturan yang sama — barang baru (belum ada di Master) pasti tanpa register.
  const formSamaTersimpan = !!item && JSON.stringify(isian.barang) === JSON.stringify(dasar.isian.barang)
    && isian.jenis_rencana === dasar.isian.jenis_rencana;
  const kunciSasaran = wajibSasaran ? `${isian.jenis_rencana}|${isian.barang ? ('id' in isian.barang ? isian.barang.id : 'baru') : ''}` : '';
  const barangBaruTanpaRegister = kunciSasaran.endsWith('|baru') && isian.jenis_rencana !== 'REHAB';
  const [tersediaForm, setTersediaForm] = useState<{ kunci: string; tersedia: boolean } | null>(null);
  useEffect(() => {
    if (!kunciSasaran || formSamaTersimpan || barangBaruTanpaRegister) return;
    const [jenis, b] = kunciSasaran.split('|');
    let batal = false;
    const t = setTimeout(async () => {
      const p = new URLSearchParams({ tersedia: '1', jenis });
      if (b && b !== 'baru') p.set('barang', b);
      const d = await fetchJson<unknown>(`/api/buku-besar-aset/aset?${p}`);
      if (!batal && d.ok) setTersediaForm({ kunci: kunciSasaran, tersedia: !!(d as unknown as { tersedia: boolean }).tersedia });
    }, 250);
    return () => { batal = true; clearTimeout(t); };
  }, [kunciSasaran, formSamaTersimpan, barangBaruTanpaRegister]);
  const tanpaRegister = formSamaTersimpan ? item!.sasaran_tersedia === false
    : barangBaruTanpaRegister || (tersediaForm?.kunci === kunciSasaran && !!kunciSasaran && !tersediaForm.tersedia);
  const sebabTanpaRegister = isian.jenis_rencana === 'REHAB' ? 'Belum ada gedung (KIB C) aktif di Buku Aset' : 'Barang ini belum punya register di Buku Aset';
  const teksSasaranKosong = !wajibSasaran ? undefined
    : tanpaRegister
      ? (sasaranBolehDiganti({ sasaran_tersedia: false, alasan: isian.alasan })
        ? `${sebabTanpaRegister} — Alasan sudah diisi, jadi boleh didanai tanpa aset sasaran.`
        : `${sebabTanpaRegister} — isi Alasan di atas sebagai gantinya (mis. "unit lama belum tercatat di KIB"). Wajib sebelum didanai.`)
      : `Wajib sebelum didanai — pilih register ${isian.jenis_rencana === 'REHAB' ? 'gedung yang direhab' : isian.jenis_rencana === 'PENGGANTIAN' ? 'yang diganti' : 'yang diperbaiki'}.`;
  // "Pakai nilai Drive" hanya mengisi form (L78); Simpan yang menulis, dengan pagar biasa.
  const bisaPakaiDrive = (s: SelBerkas) => s.l === 'rencana' && KOLOM_FORM.has(s.k)
    && !(isUsulan && (s.k === 'uraian' || s.k === 'vol' || s.k === 'harga')) && !(jenisBeku && s.k === 'jenis');
  const pakaiDrive = (s: SelBerkas) => setIsian(x => {
    const v = s.drive;
    switch (s.k) {
      case 'uraian': case 'satuan': case 'alasan': case 'kode_rekening': return { ...x, [s.k]: v === null ? '' : String(v) };
      case 'vol': case 'harga': return { ...x, [s.k]: Number(v ?? 0) };
      case 'sumber': return v ? { ...x, sumber_anggaran: String(v) } : x;
      case 'jenis': return { ...x, jenis_rencana: (v ?? '') as JenisRencana | '' };
      case 'barang': {
        if (v === null) return { ...x, barang: null };
        const b = daftarBarang.find(d => kunciNamaBarang(d.nama) === kunciNamaBarang(String(v)));
        return { ...x, barang: b ? { id: b.id, nama: b.nama } : { baru: String(v) } };
      }
      default: return x;
    }
  });
  // Dihitung dari daftar bukti di layar — bukti ditulis per aksi, jadi ini selalu angka tersimpan terbaru.
  const kBukti = item ? kelengkapanBukti(bukti.map(b => b.jenis), item.status) : null;

  // L79b: dihitung dari isian vs muatan, bukan bendera yang bisa lupa diturunkan.
  const belumTersimpan = JSON.stringify(isian) !== JSON.stringify(dasar.isian) || !referensiSama(refs, dasar.refs);

  const daftarTampil = useMemo(
    () => saringan === 'BELUM' ? daftar.filter(r => belumSaatBuka.has(r.id)) : daftar,
    [daftar, saringan, belumSaatBuka],
  );
  const posisi = aktifId === null ? -1 : daftarTampil.findIndex(r => r.id === aktifId);
  const idBerikut = posisi >= 0 ? daftarTampil[posisi + 1]?.id ?? null : daftarTampil[0]?.id ?? null;
  const idSebelum = posisi > 0 ? daftarTampil[posisi - 1].id : null;

  async function muat(id: number) {
    const nomor = ++nomorMuat.current;
    const d = await fetchJson<unknown>(`/api/buku-besar-aset?id=${id}`);
    if (nomor !== nomorMuat.current) return; // jawaban terlambat untuk item yang sudah ditinggalkan
    if (!d.ok) { setGalatMuat(d.message || 'Gagal memuat item'); return; }
    const det = d as unknown as BbaDetail;
    // Selama belum ada referensi tersimpan, slot diisi dari tautan usulan (§4.1) — dan itu
    // jadi DASAR pembanding, jadi membuka item tanpa mengetik apa pun tidak berbunyi "belum tersimpan".
    const refsAwal = det.referensi.length > 0 ? det.referensi : slotDariUsulan(det.item.tautan_usulan);
    const isianAwal = isianDari(det.item, det.sasaran, kategori);
    setInfoSasaran(det.sasaran);
    setGalatMuat('');
    setMuatan({ item: det.item, referensiTersimpan: det.referensi.length });
    setIsian(isianAwal);
    setRefs(refsAwal);
    setBukti(det.bukti);
    setDasar({ isian: isianAwal, refs: refsAwal });
    setDaftar(ds => ds.map(r => r.id === det.item.id ? det.item : r));
  }

  // Lewat microtask (pola MenuAccessPanel): `muat` menyetel state, dan memanggilnya langsung
  // di badan effect ditolak react-hooks/set-state-in-effect.
  useEffect(() => {
    if (awalId !== null) void Promise.resolve().then(() => muat(awalId));
    void Promise.resolve().then(muatBarang);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dimuat sekali saat modal dibuka; berpindah item lewat pindahKe
  }, []);

  async function bolehTinggalkan(): Promise<boolean> {
    if (!belumTersimpan) return true;
    return confirmDialog({
      title: 'Perubahan belum disimpan',
      message: 'Isian item ini belum disimpan. Tinggalkan tanpa menyimpan?',
      confirmLabel: 'Tinggalkan', variant: 'warning',
    });
  }

  async function pindahKe(id: number, sudahDitanya = false) {
    if (id === aktifId) return;
    if (!sudahDitanya && !(await bolehTinggalkan())) return;
    setGalatMuat('');
    setAktifId(id);
    void muat(id);
  }

  async function tutup() {
    if (await bolehTinggalkan()) onTutup();
  }

  /** Lencana daftar untuk item yang barusan disimpan — tanpa menyentuh isian item yang sedang dibuka. */
  async function segarkanLencana(id: number) {
    const d = await fetchJson<unknown>(`/api/buku-besar-aset?id=${id}`);
    if (!d.ok) return;
    const det = d as unknown as BbaDetail;
    setDaftar(ds => ds.map(r => r.id === id ? det.item : r));
  }

  async function simpan(lanjut: boolean) {
    if (lanjut && !belumTersimpan) { if (idBerikut !== null) void pindahKe(idBerikut, true); return; }
    if (!isian.uraian.trim()) { setTab('data'); toast.error('Uraian wajib diisi'); return; }
    const rapi = rapikanReferensi(refs);
    const tautanSalah = rapi.findIndex(r => r.url && !isSafeHttpUrl(r.url));
    if (tautanSalah >= 0) { setTab('ref'); toast.error(`Tautan referensi ke-${tautanSalah + 1} harus diawali http:// atau https://`); return; }
    if (rapi.length > MAKS_REFERENSI) { setTab('ref'); toast.error(`Referensi harga paling banyak ${MAKS_REFERENSI}`); return; }

    const dataUmum = {
      kode_rekening: isian.kode_rekening || null,
      sumber_anggaran: isian.sumber_anggaran, satuan: isian.satuan || null,
      penanggung_jawab: isian.penanggung_jawab || null, keterangan: isian.keterangan || null,
      jenis_rencana: isian.jenis_rencana || null, alasan: isian.alasan.trim() || null,
    };
    // L87: referensi, barang & aset sasaran hanya dikirim kalau berubah — `undefined` di server = jangan sentuh.
    const refBerubah = !referensiSama(refs, dasar.refs);
    const barangBerubah = JSON.stringify(isian.barang) !== JSON.stringify(dasar.isian.barang);
    const sasaranBerubah = JSON.stringify(isian.sasaran) !== JSON.stringify(dasar.isian.sasaran);
    const katBerubah = JSON.stringify(isian.kat) !== JSON.stringify(dasar.isian.kat);
    const body = modeBaru
      ? { tahun_anggaran: isian.tahun_anggaran, uraian: isian.uraian, vol: isian.vol, harga: isian.harga, ...dataUmum,
          ...(isian.kat.kategori_id ? isian.kat : {}),
          ...(isian.barang ? bodyBarang(isian.barang) : {}), ...(rapi.length ? { referensi: rapi } : {}),
          ...(isian.sasaran.length ? { aset_sasaran: isian.sasaran } : {}) }
      : {
          id: item!.id, expected_version: item!.version, ...dataUmum,
          // Baris asal-usulan: uraian/vol/harga terkunci server-side → tidak dikirim (T8).
          ...(isUsulan ? {} : { uraian: isian.uraian, vol: isian.vol, harga: isian.harga }),
          ...(katBerubah ? isian.kat : {}),
          ...(barangBerubah ? bodyBarang(isian.barang) : {}),
          ...(refBerubah ? { referensi: rapi } : {}),
          ...(sasaranBerubah ? { aset_sasaran: isian.sasaran } : {}),
        };

    setMenyimpan(true);
    try {
      const d = await fetchJson<unknown>('/api/buku-besar-aset', { method: modeBaru ? 'POST' : 'PATCH', body: JSON.stringify(body) });
      if (!d.ok) {
        if (d.code === 'VERSION_CONFLICT' && item) {
          toast.error('Item ini sudah diubah orang lain — memuat versi terbarunya.');
          void muat(item.id);
        } else toast.error(d.message || 'Gagal menyimpan');
        return;
      }
      onTersimpan();
      if (isian.barang && 'baru' in isian.barang) void muatBarang();
      if (modeBaru) {
        toast.success('Item ditambahkan — referensi & bukti dukung bisa dilengkapi di sini.');
        const id = Number((d as unknown as { id: number }).id);
        setDasar({ isian, refs });
        setAktifId(id);
        void muat(id);
        return;
      }
      toast.success('Tersimpan');
      const id = item!.id;
      if (lanjut && idBerikut !== null) {
        void segarkanLencana(id);
        void pindahKe(idBerikut, true);
      } else void muat(id);
    } finally { setMenyimpan(false); }
  }

  /** §7.7 "Pakai sebagai referensi": menyalin ke ISIAN saja; tanggal ceknya tetap tanggal lama — kelihatan perlu dicek ulang. */
  function pakaiReferensi(r: ReferensiIsian) {
    if (refs.length >= MAKS_REFERENSI) { toast.error(`Referensi harga paling banyak ${MAKS_REFERENSI}`); return; }
    setRefs(rs => [...rs, { ...r }]);
    setTab('ref');
    toast.success('Ditambahkan ke referensi — tanggal cek lama dipertahankan; cek ulang harganya.');
  }

  const ringkas = ringkasHarga(refs);
  const selisih = selisihAtasTertinggi(isian.harga, ringkas);
  const jumlahSah = refs.filter(referensiSah).length;
  const dariUsulan = (r: ReferensiIsian) => !!muatan && muatan.referensiTersimpan === 0 && !!r.url && (item?.tautan_usulan.includes(r.url) ?? false);

  const inp: React.CSSProperties = { border: `1px solid ${c.border}`, borderRadius: 6, padding: '6px 9px', fontSize: 13, color: c.text, background: c.input, minWidth: 0, width: '100%', boxSizing: 'border-box' };
  const num: React.CSSProperties = { ...inp, fontFamily: MONO, textAlign: 'right' };
  const kunci: React.CSSProperties = { opacity: .7, cursor: 'not-allowed' };
  const ikonBtn: React.CSSProperties = { background: 'transparent', border: `1px solid ${c.border}`, color: c.sub, borderRadius: 6, width: 30, height: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 };

  const judul = modeBaru ? 'Tambah Item' : item ? item.uraian : 'Memuat item…';
  const tabs: { k: TabItem; label: string; mati?: string }[] = [
    { k: 'data', label: 'Data item' },
    { k: 'ref', label: `Referensi harga (${jumlahSah})` },
    { k: 'bukti', label: `Bukti dukung (${bukti.length})`, mati: modeBaru ? 'Simpan item dulu — bukti menempel pada item yang sudah tersimpan.' : undefined },
  ];
  const tampilDaftar = daftarAwal !== null;

  return (
    <div onClick={tutup} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <style>{MI_CSS}</style>
      {ambilBuka && isian.barang && 'id' in isian.barang && (
        <AmbilPenawaran c={c} barangId={isian.barang.id} barangNama={isian.barang.nama} sisa={MAKS_REFERENSI - refs.length}
          sudah={new Set(refs.map(r => r.penawaran_item_id).filter((x): x is number => !!x))} onTutup={() => setAmbilBuka(false)}
          onPakai={baru => { setRefs(rs => [...rs, ...baru].slice(0, MAKS_REFERENSI)); setAmbilBuka(false); toast.success(`${baru.length} penawaran disalin ke referensi — tersimpan saat Simpan.`); }} />
      )}
      <div onClick={e => e.stopPropagation()} className="bba-mi-kotak" style={{ background: c.card, color: c.text, border: `1px solid ${c.border}` }}>
        {/* Kepala */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderBottom: `1px solid ${c.border}` }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{judul}</div>
            {item && <div style={{ fontSize: 11.5, color: c.sub, fontFamily: MONO }}>{item.canonical_id} · {item.tahun_anggaran} · {fmtVol(item.vol)} {item.satuan || ''}</div>}
          </div>
          {item && <GarisTahap tahap={tahapRencana(item)} sub={c.sub} />}
          {tampilDaftar && daftarTampil.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span className="bba-mi-pager" style={{ alignItems: 'center', gap: 4 }}>
                <button type="button" aria-label="Item sebelumnya" style={ikonBtn} disabled={idSebelum === null} onClick={() => idSebelum !== null && void pindahKe(idSebelum)}><ChevronLeft size={15} /></button>
                <button type="button" aria-label="Item berikutnya" style={ikonBtn} disabled={idBerikut === null} onClick={() => idBerikut !== null && void pindahKe(idBerikut)}><ChevronRight size={15} /></button>
              </span>
              <span style={{ fontSize: 12, color: c.sub, fontFamily: MONO, whiteSpace: 'nowrap' }}>{posisi >= 0 ? posisi + 1 : '–'} dari {daftarTampil.length}</span>
            </div>
          )}
          <button type="button" aria-label="Tutup" onClick={tutup} style={{ background: 'none', border: 'none', color: c.text, cursor: 'pointer', padding: 4, display: 'flex' }}><X size={18} /></button>
        </div>

        <div className={`bba-mi-badan${tampilDaftar ? '' : ' tanpa-daftar'}`}>
          {/* Kolom kiri — daftar item */}
          {tampilDaftar && (
            <div className="bba-mi-daftar" style={{ borderRight: `1px solid ${c.border}` }}>
              <div style={{ display: 'flex', gap: 6, padding: '10px 10px 8px' }}>
                {(['BELUM', 'SEMUA'] as const).map(s => (
                  <button key={s} type="button" onClick={() => setSaringan(s)}
                    style={{ flex: 1, padding: '4px 8px', fontSize: 11.5, fontWeight: 600, borderRadius: 20, cursor: 'pointer',
                      border: `1px solid ${saringan === s ? '#EF9F27' : c.border}`, background: saringan === s ? 'rgba(239,159,39,.15)' : 'transparent', color: saringan === s ? '#EF9F27' : c.sub }}>
                    {s === 'BELUM' ? `Belum (${belumSaatBuka.size})` : `Semua (${daftar.length})`}
                  </button>
                ))}
              </div>
              <div style={{ overflow: 'auto', flex: 1 }}>
                {daftarTampil.length === 0 && <div style={{ fontSize: 12, color: c.sub, padding: 12 }}>Semua item di daftar ini referensinya sudah lengkap saat modal dibuka.</div>}
                {daftarTampil.map(r => {
                  const aktif = r.id === aktifId;
                  return (
                    <button key={r.id} type="button" onClick={() => void pindahKe(r.id)}
                      style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', padding: '7px 10px', border: 'none', cursor: 'pointer',
                        borderLeft: `3px solid ${aktif ? '#EF9F27' : 'transparent'}`, background: aktif ? 'rgba(239,159,39,.10)' : 'transparent', color: c.text }}>
                      <span style={{ flex: 1, minWidth: 0, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.uraian}</span>
                      <LencanaRef row={r} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Kolom tengah — kartu item + kartu barang (§4.4/§5.3; kondisi eksisting menyusul §6) */}
          <div className="bba-mi-kartu" style={{ borderRight: `1px solid ${c.border}` }}>
            {modeBaru ? (
              <div style={{ fontSize: 12.5, color: c.sub, lineHeight: 1.6 }}>
                Item baru tahun <b style={{ color: c.text, fontFamily: MONO }}>{isian.tahun_anggaran}</b>.
                Isi Data item, lalu referensi harga bila sudah ada. Bukti dukung bisa ditambahkan sesudah item tersimpan.
              </div>
            ) : item ? (
              <KartuItem item={item} kBukti={kBukti} c={c} />
            ) : (
              <div style={{ fontSize: 12.5, color: galatMuat ? '#E24B4A' : c.sub }}>{galatMuat || 'Memuat…'}</div>
            )}
            {(modeBaru || item) && (
              <div className="bba-mi-barang" style={{ borderTop: `1px solid ${c.border}`, marginTop: 12, paddingTop: 10 }}>
                {isian.barang && 'id' in isian.barang ? <>
                  <KartuBarang barangId={isian.barang.id} tahun={isian.tahun_anggaran} c={c} tandaiTahun={isian.tahun_anggaran} ringkas
                    jenis={isian.jenis_rencana || null} kecualiId={item?.id}
                    onPakaiReferensi={bolehUbah && !refBeku ? pakaiReferensi : undefined} />
                  {isian.barang.id !== item?.barang_id && (
                    <div style={{ fontSize: 11, color: '#BA7517', marginTop: 6 }}>Belum disimpan — angka di atas belum memuat item ini.</div>
                  )}
                </> : isian.barang ? (
                  <div style={{ fontSize: 12, color: c.sub, lineHeight: 1.5 }}>Barang baru <b style={{ color: c.text }}>“{isian.barang.baru}”</b> dibuat saat Simpan — belum ada riwayat.</div>
                ) : (
                  <div style={{ fontSize: 12, color: c.sub, lineHeight: 1.5 }}>
                    Belum ditautkan ke barang. Pilih barangnya di <b>Data item</b> supaya riwayat beli dan yang sedang diproses terlihat di sini.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Kolom kanan — tab */}
          <div className="bba-mi-kanan">
            <div style={{ display: 'flex', gap: 4, padding: '8px 12px 0', borderBottom: `1px solid ${c.border}`, flexWrap: 'wrap' }}>
              {tabs.map(t => (
                <button key={t.k} type="button" disabled={!!t.mati} data-tooltip={t.mati} onClick={() => setTab(t.k)}
                  style={{ padding: '7px 12px', fontSize: 12.5, fontWeight: 600, background: 'transparent', border: 'none', cursor: t.mati ? 'not-allowed' : 'pointer',
                    borderBottom: `2px solid ${tab === t.k ? '#EF9F27' : 'transparent'}`, color: tab === t.k ? c.text : c.sub, opacity: t.mati ? .5 : 1 }}>
                  {t.label}
                </button>
              ))}
            </div>
            <div style={{ padding: 14, overflow: 'auto', flex: 1 }}>
              {memuat ? <div style={{ fontSize: 12.5, color: c.sub }}>Memuat…</div>
                : galatMuat ? <div style={{ fontSize: 12.5, color: '#E24B4A' }}>{galatMuat}</div>
                : tab === 'data' ? (
                  <>
                  {item && (
                    <KotakDrive key={item.id} c={c} sel={selUntuk(drive ?? null, ['rencana', 'pengadaan'], item.id)}
                      bolehPakai={bolehUbah} bolehLembar={drive?.bolehLembar ?? {}}
                      bisaPakai={bisaPakaiDrive} onPakai={pakaiDrive} onBerubah={() => onDriveBerubah?.()} />
                  )}
                  <fieldset disabled={!bolehUbah} style={FIELDSET_POLOS}>
                  <div className="bba-mi-grid2">
                    {isUsulan && (
                      <div style={{ gridColumn: '1 / -1', fontSize: 12, color: '#7C5CFC', background: 'rgba(124,92,252,.12)', border: '1px solid rgba(124,92,252,.4)', borderRadius: 6, padding: '6px 10px' }}>
                        Baris asal Usulan Kebutuhan — uraian, vol, dan harga terkunci (sumber kebenaran: usulan).
                      </div>
                    )}
                    <Field label="Tahun"><PrimaNumberField value={isian.tahun_anggaran} disabled={!modeBaru} onChange={e => setIsian({ ...isian, tahun_anggaran: Number(e.target.value) })} /></Field>
                    <Field label="Sumber"><select value={isian.sumber_anggaran} onChange={e => setIsian({ ...isian, sumber_anggaran: e.target.value })} style={inp}>{SUMBER_ANGGARAN.map(s => <option key={s}>{s}</option>)}</select></Field>
                    <Field label="Nama kebutuhan & spesifikasi *" full>
                      <input value={isian.uraian} readOnly={isUsulan} placeholder="mis. Kursi roda pasien dewasa dengan sandaran kaki yang dapat dilepas" onChange={e => setIsian({ ...isian, uraian: e.target.value })} style={isUsulan ? { ...inp, ...kunci } : inp} />
                    </Field>
                    <div style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <span style={{ fontSize: 11, opacity: .8 }}>Barang <span style={{ opacity: .8 }}>— pilih jenis umum dari Master; rincian kebutuhan ditulis di atas</span></span>
                      <PilihBarang daftar={daftarBarang} nilai={isian.barang} saran={isian.barang ? null : saranBarang(isian.uraian, daftarBarang)}
                        onUbah={barang => {
                          // Kategori ikut Master Barang bila masih kosong / masih isian otomatis barang sebelumnya (tidak menimpa pilihan tangan).
                          const kat = kategoriSaatGantiBarang(isian, katDari(isian.barang), katDari(barang));
                          setIsian({ ...isian, barang, ...(kat ?? {}) });
                        }} c={c} inp={inp} />
                    </div>
                    {jenisBeku && item && (
                      <div style={{ gridColumn: '1 / -1', fontSize: 12, color: c.sub, background: 'rgba(124,92,252,.10)', border: '1px solid rgba(124,92,252,.35)', borderRadius: 6, padding: '6px 10px', lineHeight: 1.5 }}>
                        Jenis rencana dan aset sasaran dikunci sejak item <b style={{ color: c.text }}>{LABEL_STATUS[item.status]}</b> — tanda
                        &quot;siap dihapus&quot; dan antrean Buku Aset dihitung dari keduanya.
                      </div>
                    )}
                    <Field label="Jenis rencana" full>
                      <select value={isian.jenis_rencana} disabled={jenisBeku} onChange={e => setIsian({ ...isian, jenis_rencana: e.target.value as JenisRencana | '' })} style={{ ...inp, ...(jenisBeku ? kunci : {}) }}>
                        <option value="">— belum digolongkan —</option>
                        {JENIS_RENCANA.map(j => <option key={j} value={j}>{LABEL_JENIS[j]} — {KAPAN_JENIS[j]}</option>)}
                      </select>
                    </Field>
                    <Field label="Alasan" full>
                      <textarea value={isian.alasan} maxLength={1000} onChange={e => setIsian({ ...isian, alasan: e.target.value })} style={{ ...inp, minHeight: 48 }}
                        placeholder={isian.jenis_rencana === 'PENGGANTIAN' ? 'mis. ganti 2 unit rusak berat perolehan 2016' : isian.jenis_rencana === 'PENAMBAHAN' ? 'mis. tempat tidur ICU 6 → 8 pada 2027' : 'Kenapa rencana ini perlu'} />
                    </Field>
                    <fieldset disabled={jenisBeku} style={{ ...FIELDSET_POLOS, gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 4, ...(jenisBeku ? kunci : {}),
                      ...(wajibSasaran && isian.sasaran.length === 0 && !jenisBeku ? { border: '1px solid rgba(186,117,23,.55)', background: 'rgba(186,117,23,.06)', borderRadius: 8, padding: '8px 10px' } : {}) }}>
                      <span style={{ fontSize: 11, opacity: .8 }}>Aset sasaran{wajibSasaran ? ' *' : ''} <span style={{ opacity: .8 }}>— register di Buku Aset yang diganti, diperbaiki, atau direhab</span></span>
                      <PilihSasaran c={c} inp={inp} barangId={isian.barang && 'id' in isian.barang ? isian.barang.id : null}
                        wajib={wajibSasaran && !tanpaRegister} teksKosong={teksSasaranKosong}
                        dipilih={isian.sasaran.map(id => infoSasaran.find(x => x.id === id)).filter((x): x is SasaranRencana => !!x)}
                        onUbah={xs => { setInfoSasaran(lama => [...lama.filter(x => !xs.some(y => y.id === x.id)), ...xs]); setIsian({ ...isian, sasaran: urutId(xs) }); }} />
                    </fieldset>
                    <Field label="Kategori · Jenis · Kode Rekening" full>
                      <PilihKategori c={c} master={kategori} inp={inp} teksLama={item?.jenis_kategori ?? item?.kategori_aset}
                        nilai={{ ...isian.kat, kode_rekening: isian.kode_rekening }}
                        onChange={n => setIsian({ ...isian, kat: { kategori_id: n.kategori_id, jenis_kategori_id: n.jenis_kategori_id }, kode_rekening: n.kode_rekening })} />
                      {katBarangKini && (samaDenganKatBarang(isian, katBarangKini)
                        ? <span style={{ fontSize: 10.5, fontWeight: 700, color: '#1D9E75', marginTop: 4 }}>✓ dari Master Barang — tetap bisa diubah (mis. perbaikan masuk Belanja Pemeliharaan)</span>
                        : <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 4, fontSize: 11.5, color: c.sub }}>
                            Master Barang: {[namaKategori(katBarangKini.kategori_id, 'induk'), namaKategori(katBarangKini.jenis_kategori_id, 'jenis'), katBarangKini.kode_rekening].filter(Boolean).join(' › ')}
                            <button type="button" onClick={() => setIsian({ ...isian, kat: { kategori_id: katBarangKini.kategori_id, jenis_kategori_id: katBarangKini.jenis_kategori_id }, kode_rekening: katBarangKini.kode_rekening ?? '' })}
                              style={{ background: 'none', border: 'none', color: '#7C5CFC', cursor: 'pointer', fontSize: 11.5, padding: 0, textDecoration: 'underline' }}>Pakai kategori ini</button>
                          </div>)}
                    </Field>
                    <Field label="Vol"><PrimaNumberField value={isian.vol} disabled={isUsulan} onChange={e => setIsian({ ...isian, vol: Number(e.target.value) })} /></Field>
                    <Field label="Satuan"><SatuanCombobox value={isian.satuan} onChange={v => setIsian({ ...isian, satuan: v })} style={inp} placeholder="Pilih / ketik satuan…" /></Field>
                    <Field label="Harga satuan">{isUsulan
                      ? <input type="text" readOnly value={fmtRp(isian.harga)} style={{ ...num, ...kunci }} />
                      : <InputNominal value={isian.harga} onChange={v => setIsian({ ...isian, harga: v })} style={num} />}</Field>
                    <Field label={isUsulan ? 'Nilai Rencana (dari putusan usulan)' : 'Nilai Rencana (vol × harga)'}><input type="text" readOnly value={fmtRp(isUsulan ? (item?.nilai_rencana ?? 0) : isian.vol * isian.harga)} style={{ ...num, ...kunci }} /></Field>
                    <Field label="Penanggung Jawab" full><input value={isian.penanggung_jawab} onChange={e => setIsian({ ...isian, penanggung_jawab: e.target.value })} style={inp} /></Field>
                    <Field label="Keterangan" full><textarea value={isian.keterangan} onChange={e => setIsian({ ...isian, keterangan: e.target.value })} style={{ ...inp, minHeight: 54 }} /></Field>
                  </div>
                  </fieldset>
                  </>
                ) : tab === 'ref' ? (
                  <fieldset disabled={!bolehUbah || refBeku} style={FIELDSET_POLOS}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {refBeku && item && (
                      <div style={{ fontSize: 12, color: c.sub, background: 'rgba(124,92,252,.10)', border: '1px solid rgba(124,92,252,.35)', borderRadius: 6, padding: '6px 10px', lineHeight: 1.5 }}>
                        Referensi dibekukan sejak item <b style={{ color: c.text }}>{LABEL_STATUS[item.status]}</b> — ini catatan harga saat membeli,
                        dipakai lagi waktu barang yang sama direncanakan berikutnya. Harga satuan tetap bisa diubah di Data item.
                      </div>
                    )}
                    {refs.length === 0 && <div style={{ fontSize: 12.5, color: c.sub }}>Belum ada referensi harga. Target 3 referensi — e-Katalog, toko daring, atau penawaran toko.</div>}
                    {refs.map((r, i) => (
                      <BarisReferensi key={i} r={r} nomor={i + 1} c={c} inp={inp} num={num} ikonBtn={ikonBtn} dariUsulan={dariUsulan(r)}
                        ubah={baru => setRefs(rs => rs.map((x, j) => j === i ? baru : x))}
                        hapus={() => setRefs(rs => rs.filter((_, j) => j !== i))} />
                    ))}
                    <div style={{ border: `1px solid ${c.border}`, borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12, color: c.sub }}>
                        <span>Ref sah <b style={{ fontFamily: MONO, color: jumlahSah >= 3 ? '#1D9E75' : '#BA7517' }}>{jumlahSah}/3</b></span>
                        {ringkas ? <>
                          <span>Terendah <b style={{ fontFamily: MONO, color: c.text }}>{fmtAngka(ringkas.terendah)}</b></span>
                          <span>Rata-rata <b style={{ fontFamily: MONO, color: c.text }}>{fmtAngka(ringkas.rata)}</b></span>
                          <span>Tertinggi <b style={{ fontFamily: MONO, color: c.text }}>{fmtAngka(ringkas.tertinggi)}</b></span>
                        </> : <span>Ringkasan harga muncul begitu ada referensi berharga dengan tautan atau berkas.</span>}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 12, color: c.sub }}>Harga satuan</span>
                        <div style={{ width: 170 }}>{isUsulan
                          ? <input type="text" readOnly value={fmtAngka(isian.harga)} style={{ ...num, ...kunci }} />
                          : <InputNominal value={isian.harga} onChange={v => setIsian({ ...isian, harga: v })} style={num} />}</div>
                        {selisih > 0 && <span style={{ fontSize: 12, color: '#BA7517', fontWeight: 600 }}>Di atas referensi tertinggi (selisih {fmtRp(selisih)})</span>}
                      </div>
                      {isUsulan && <div style={{ fontSize: 11.5, color: c.sub }}>Harga baris usulan terkunci — referensi di sini menjadi pembanding.</div>}
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <PrimaButton variant="purple" size="sm" disabled={refs.length >= MAKS_REFERENSI} data-tooltip={refs.length >= MAKS_REFERENSI ? `Paling banyak ${MAKS_REFERENSI} referensi` : undefined} onClick={() => setRefs(rs => [...rs, refBaru()])}>+ Ketik manual</PrimaButton>
                      {(() => {
                        const brg = isian.barang && 'id' in isian.barang ? isian.barang : null;
                        const sebab = !brg ? 'Pilih barang dulu di tab Data item — penawaran dicari per barang.' : refs.length >= MAKS_REFERENSI ? `Paling banyak ${MAKS_REFERENSI} referensi` : null;
                        return <PrimaButton variant="purple" size="sm" disabled={!!sebab} data-tooltip={sebab ?? undefined} onClick={() => setAmbilBuka(true)}>Ambil dari penawaran</PrimaButton>;
                      })()}
                      {!isUsulan && <>
                        <PrimaButton variant="ghost" size="sm" disabled={!ringkas} onClick={() => ringkas && setIsian({ ...isian, harga: ringkas.terendah })}>Pakai terendah</PrimaButton>
                        <PrimaButton variant="ghost" size="sm" disabled={!ringkas} onClick={() => ringkas && setIsian({ ...isian, harga: ringkas.rata })}>Pakai rata-rata</PrimaButton>
                      </>}
                    </div>
                  </div>
                  </fieldset>
                ) : item ? (
                  <PanelBukti item={item} bukti={bukti} kBukti={kBukti} c={c} inp={inp} ikonBtn={ikonBtn} bolehUbah={bolehBukti}
                    onBerubah={b => { setBukti(b); onTersimpan(); }} />
                ) : null}
            </div>
          </div>
        </div>

        {/* Kaki */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', borderTop: `1px solid ${c.border}`, flexWrap: 'wrap' }}>
          {tampilDaftar && <PrimaButton variant="ghost" disabled={idSebelum === null} onClick={() => idSebelum !== null && void pindahKe(idSebelum)}>← Sebelumnya</PrimaButton>}
          <span style={{ flex: 1, fontSize: 11.5, color: belumTersimpan ? '#BA7517' : c.sub }}>{belumTersimpan ? 'Ada perubahan yang belum disimpan' : item ? <BukaFolderDrive jenis="rencana" id={item.id} warnaSub={c.sub} /> : ''}</span>
          {bolehUbah && (
          <PrimaButton menulis variant={tampilDaftar ? 'ghost' : 'primary'} disabled={menyimpan || memuat || !!galatMuat || !belumTersimpan}
            data-tooltip={!belumTersimpan && !menyimpan ? 'Belum ada perubahan' : undefined} onClick={() => void simpan(false)}>
            {menyimpan ? 'Menyimpan…' : 'Simpan'}
          </PrimaButton>
          )}
          {tampilDaftar && !bolehUbah && (
            <PrimaButton variant="ghost" disabled={idBerikut === null} onClick={() => idBerikut !== null && void pindahKe(idBerikut)}>Berikutnya →</PrimaButton>
          )}
          {tampilDaftar && bolehUbah && (
            <PrimaButton menulis variant="primary" disabled={menyimpan || memuat || !!galatMuat || idBerikut === null}
              data-tooltip={idBerikut === null ? 'Ini item terakhir di daftar' : undefined} onClick={() => void simpan(true)}>
              {belumTersimpan ? 'Simpan dan berikutnya →' : 'Berikutnya →'}
            </PrimaButton>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return <label style={{ display: 'flex', flexDirection: 'column', gap: 4, gridColumn: full ? '1 / -1' : undefined, minWidth: 0 }}>
    <span style={{ fontSize: 11, opacity: .8 }}>{label}</span>{children}
  </label>;
}

function KartuItem({ item, kBukti, c }: { item: BbaRow; kBukti: KelengkapanBukti | null; c: Warna }) {
  const ditolak = item.usulan_keputusan === 'DITOLAK';
  const baris: [string, React.ReactNode][] = [
    ['Status', ditolak
      ? <span style={{ background: '#E24B4A', color: '#fff', fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 20 }}>DITOLAK</span>
      : <span style={{ background: STATUS_COLOR[item.status], color: '#fff', fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 20 }}>{item.status}</span>],
    ['Volume', <span key="v" style={{ fontFamily: MONO }}>{fmtVol(item.vol)} {item.satuan || ''}</span>],
    ['Harga satuan', <span key="h" style={{ fontFamily: MONO }}>{fmtRp(item.harga)}</span>],
    ['Nilai rencana', <span key="n" style={{ fontFamily: MONO }}>{fmtRp(item.nilai_rencana)}</span>],
    ['Realisasi', ditolak ? '—' : <span key="r" style={{ fontFamily: MONO }}>{fmtVol(item.vol_realisasi)}/{fmtVol(item.vol)} · {fmtRp(item.nilai_realisasi)}</span>],
    ['Jenis', item.jenis_rencana ? LABEL_JENIS[item.jenis_rencana] : <span key="j" style={{ color: '#BA7517' }}>belum digolongkan</span>],
    ['Anggaran', <span key="ang" style={{ color: item.anggaran === 'DIDANAI' ? '#1D9E75' : item.anggaran === 'TIDAK_DIDANAI' ? '#E24B4A' : c.sub, fontWeight: 600 }}>{LABEL_ANGGARAN[item.anggaran]}</span>],
    ['Asal', item.origin === 'USULAN'
      ? <span key="a">Usulan <span style={{ fontFamily: MONO }}>{item.usulan_no}</span>{item.sub_bidang ? ` · ${item.sub_bidang}` : ''}</span>
      : 'Manual'],
    ['Referensi', <LencanaRef key="ref" row={item} />],
    ['Bukti', <LencanaBukti key="b" bukti={kBukti} />],
  ];
  return (
    <div className="bba-mi-kartu-isi">
      <div style={{ fontSize: 11, color: c.sub, marginBottom: 2 }}>Ringkasan item</div>
      {baris.map(([k, v]) => (
        <div key={k} className="bba-mi-kv" style={{ borderBottom: `1px solid ${c.border}` }}>
          <span style={{ color: c.sub }}>{k}</span><span style={{ textAlign: 'right' }}>{v}</span>
        </div>
      ))}
      {item.pengusul && <div style={{ fontSize: 11.5, color: c.sub, marginTop: 6 }}>Pengusul: {item.pengusul}</div>}
    </div>
  );
}

type GayaInput = { c: Warna; inp: React.CSSProperties; ikonBtn: React.CSSProperties };

function BarisReferensi({ r, nomor, c, inp, num, ikonBtn, dariUsulan, ubah, hapus }: GayaInput & {
  r: ReferensiIsian; nomor: number; num: React.CSSProperties; dariUsulan: boolean;
  ubah: (r: ReferensiIsian) => void; hapus: () => void;
}) {
  const [mengunggah, setMengunggah] = useState(false);
  const pilihBerkas = useRef<HTMLInputElement>(null);
  const href = safeHref(r.url);
  const sah = referensiSah(r);

  async function unggah(file: File) {
    setMengunggah(true);
    try {
      const h = await unggahBerkas(file);
      if (h) ubah({ ...r, file_id: h.fileId });
    } finally { setMengunggah(false); }
  }

  return (
    <div style={{ border: `1px solid ${sah ? 'rgba(29,158,117,.45)' : c.border}`, borderRadius: 10, padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: c.sub }}>
        <span style={{ fontFamily: MONO }}>#{nomor}</span>
        {dariUsulan && <span style={{ color: '#7C5CFC', fontWeight: 600 }}>dari usulan — isi harganya</span>}
        {!sah && !dariUsulan && <span>belum dihitung: perlu harga + tautan atau berkas</span>}
        <span style={{ flex: 1 }} />
        <Tip label="Hapus referensi ini"><DeleteButton iconSize={12} onClick={hapus} /></Tip>
      </div>
      <div className="bba-mi-ref-a">
        <select value={r.sumber} onChange={e => ubah({ ...r, sumber: e.target.value as ReferensiIsian['sumber'] })} style={inp} aria-label="Sumber referensi">
          {SUMBER_REFERENSI.map(s => <option key={s} value={s}>{LABEL_SUMBER[s]}</option>)}
        </select>
        <input value={r.nama_penyedia ?? ''} placeholder="Penyedia / toko" onChange={e => ubah({ ...r, nama_penyedia: e.target.value })} style={inp} aria-label="Nama penyedia" />
        <InputNominal nullable value={r.harga} placeholder="Harga satuan" onChange={v => ubah({ ...r, harga: v })} style={num} />
      </div>
      <input value={r.merk_tipe ?? ''} maxLength={160} placeholder="Merk / tipe (mis. Omron HEM-7120)" onChange={e => ubah({ ...r, merk_tipe: e.target.value })} style={inp} aria-label="Merk dan tipe" />
      <div className="bba-mi-ref-b">
        <input value={r.url ?? ''} placeholder="https://… (e-Katalog, Shopee, Tokopedia)"
          onChange={e => { const url = e.target.value; ubah({ ...r, url, sumber: tebakSumber(url) ?? r.sumber }); }}
          style={{ ...inp, borderColor: r.url && !isSafeHttpUrl(r.url) ? '#E24B4A' : c.border }} aria-label="Tautan referensi" />
        <input type="date" value={r.tgl_cek ?? ''} onChange={e => ubah({ ...r, tgl_cek: e.target.value || null })} style={inp} aria-label="Tanggal dicek" />
        <div style={{ display: 'flex', gap: 4 }}>
          {href
            ? <Tip label="Buka tautan"><a href={href} target="_blank" rel="noopener noreferrer" style={{ ...ikonBtn, textDecoration: 'none' }} aria-label="Buka tautan"><ExternalLink size={14} /></a></Tip>
            : <span style={{ ...ikonBtn, opacity: .35, cursor: 'default' }}><ExternalLink size={14} /></span>}
          {r.file_id
            ? <>
                <Tip label="Buka tangkapan layar / nota"><a href={unduhBerkas(r.file_id)} target="_blank" rel="noopener noreferrer" style={{ ...ikonBtn, textDecoration: 'none', color: '#1D9E75', borderColor: '#1D9E75' }} aria-label="Buka berkas"><Paperclip size={14} /></a></Tip>
                <Tip label="Lepas berkas dari referensi"><button type="button" style={ikonBtn} onClick={() => ubah({ ...r, file_id: null })} aria-label="Lepas berkas"><X size={14} /></button></Tip>
              </>
            : <Tip label={mengunggah ? 'Mengunggah…' : 'Unggah tangkapan layar / nota'}>
                <button type="button" style={ikonBtn} disabled={mengunggah} onClick={() => pilihBerkas.current?.click()} aria-label="Unggah berkas"><Paperclip size={14} /></button>
              </Tip>}
          <input ref={pilihBerkas} type="file" accept={BERKAS_DITERIMA} style={{ display: 'none' }}
            onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void unggah(f); }} />
        </div>
      </div>
    </div>
  );
}

function PanelBukti({ item, bukti, kBukti, c, inp, ikonBtn, bolehUbah, onBerubah }: GayaInput & {
  item: BbaRow; bukti: BbaBukti[]; kBukti: KelengkapanBukti | null; bolehUbah: boolean; onBerubah: (b: BbaBukti[]) => void;
}) {
  const [jenis, setJenis] = useState<JenisBukti>('BUKTI_BELI');
  const [nama, setNama] = useState('');
  const [url, setUrl] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [berkas, setBerkas] = useState<File | null>(null);
  const [mengirim, setMengirim] = useState(false);
  const pilihBerkas = useRef<HTMLInputElement>(null);
  const lampiranUsulan = safeFileHref(item.lampiran_usulan);

  async function tambah() {
    if (!berkas && !url.trim()) { toast.error('Pilih berkas atau isi tautan bukti'); return; }
    if (url.trim() && !isSafeHttpUrl(url)) { toast.error('Tautan harus diawali http:// atau https://'); return; }
    const namaAkhir = nama.trim() || berkas?.name || '';
    if (!namaAkhir) { toast.error('Nama bukti wajib diisi'); return; }
    setMengirim(true);
    try {
      // Berkas diunggah saat Tambah ditekan, bukan saat dipilih: memilih lalu batal tidak meninggalkan berkas yatim di Drive.
      const h = berkas ? await unggahBerkas(berkas) : null;
      if (berkas && !h) return;
      const d = await fetchJson<unknown>('/api/buku-besar-aset/bukti', {
        method: 'POST',
        body: JSON.stringify({ aset_id: item.id, jenis, nama: namaAkhir, url: url.trim() || null, file_id: h?.fileId ?? null, keterangan: keterangan.trim() || null }),
      });
      if (!d.ok) { toast.error(d.message || 'Gagal menambah bukti'); return; }
      toast.success('Bukti ditambahkan');
      setNama(''); setUrl(''); setKeterangan(''); setBerkas(null);
      onBerubah((d as unknown as { bukti: BbaBukti[] }).bukti);
    } finally { setMengirim(false); }
  }

  async function hapus(b: BbaBukti) {
    if (!(await confirmDialog({
      title: 'Hapus bukti',
      message: b.file_id
        ? `Lepas "${b.nama}" dari item ini? Berkasnya tetap tersimpan di Drive sebagai jejak audit.`
        : `Lepas "${b.nama}" dari item ini?`,
      confirmLabel: 'Hapus', variant: 'danger',
    }))) return;
    const d = await fetchJson<unknown>(`/api/buku-besar-aset/bukti?id=${b.id}`, { method: 'DELETE' });
    if (!d.ok) { toast.error(d.message || 'Gagal menghapus bukti'); return; }
    toast.success('Bukti dilepas');
    onBerubah((d as unknown as { bukti: BbaBukti[] }).bukti);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {bolehUbah && (
        <div style={{ fontSize: 11.5, color: c.sub, background: 'rgba(124,92,252,.08)', border: '1px solid rgba(124,92,252,.3)', borderRadius: 6, padding: '6px 10px' }}>
          Bukti tersimpan langsung saat ditambah atau dihapus — tidak menunggu tombol Simpan.
        </div>
      )}
      {buktiBelumLengkap(kBukti) && (
        <div style={{ fontSize: 12, color: '#BA7517' }}>
          Bukti {kBukti!.n}/{kBukti!.target}: lengkapi bukti beli, BAST, dan foto barang.
        </div>
      )}
      {lampiranUsulan && (
        <div style={{ fontSize: 12, color: c.sub }}>
          Lampiran usulan: <a href={lampiranUsulan} target="_blank" rel="noopener noreferrer" style={{ color: '#7C5CFC' }}>buka berkas dari Usulan Kebutuhan</a>
        </div>
      )}
      {bukti.length === 0 && <div style={{ fontSize: 12.5, color: c.sub }}>Belum ada bukti dukung.</div>}
      {bukti.map(b => {
        const href = b.file_id ? unduhBerkas(b.file_id) : safeHref(b.url);
        return (
          <div key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 8, border: `1px solid ${c.border}`, borderRadius: 10, padding: '7px 10px' }}>
            <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 20, border: `1px solid ${c.border}`, color: c.sub, whiteSpace: 'nowrap' }}>{LABEL_JENIS_BUKTI[b.jenis]}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.nama}</div>
              <div style={{ fontSize: 11, color: c.sub }}>{b.keterangan ? `${b.keterangan} · ` : ''}{b.oleh ?? '—'} · <span style={{ fontFamily: MONO }}>{b.created_at}</span></div>
            </div>
            {href && <Tip label={b.file_id ? 'Buka berkas' : 'Buka tautan'}><a href={href} target="_blank" rel="noopener noreferrer" style={{ ...ikonBtn, textDecoration: 'none' }} aria-label="Buka bukti"><ExternalLink size={14} /></a></Tip>}
            {bolehUbah && <Tip label="Lepas bukti ini"><DeleteButton iconSize={12} onClick={() => void hapus(b)} /></Tip>}
          </div>
        );
      })}
      {!bolehUbah ? null : bukti.length < MAKS_BUKTI ? (
        <div style={{ border: `1px dashed ${c.border}`, borderRadius: 10, padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="bba-mi-ref-a">
            <select value={jenis} onChange={e => setJenis(e.target.value as JenisBukti)} style={inp} aria-label="Jenis bukti">
              {JENIS_BUKTI.map(j => <option key={j} value={j}>{LABEL_JENIS_BUKTI[j]}</option>)}
            </select>
            <input value={nama} placeholder={berkas ? berkas.name : 'Nama bukti (mis. Faktur PT X)'} onChange={e => setNama(e.target.value)} style={inp} aria-label="Nama bukti" />
            <div style={{ display: 'flex', gap: 4, alignItems: 'center', minWidth: 0 }}>
              <button type="button" style={{ ...ikonBtn, width: 'auto', padding: '0 10px', gap: 5, fontSize: 12, color: berkas ? '#1D9E75' : c.sub }} onClick={() => pilihBerkas.current?.click()}>
                <Paperclip size={13} />{berkas ? 'Ganti berkas' : 'Pilih berkas'}
              </button>
              {berkas && <Tip label="Batal pilih berkas"><button type="button" style={ikonBtn} onClick={() => setBerkas(null)} aria-label="Batal pilih berkas"><X size={14} /></button></Tip>}
              <input ref={pilihBerkas} type="file" accept={BERKAS_DITERIMA} style={{ display: 'none' }}
                onChange={e => { const f = e.target.files?.[0] ?? null; e.target.value = ''; setBerkas(f); }} />
            </div>
          </div>
          <div className="bba-mi-grid2">
            <input value={url} placeholder="atau tautan https://…" onChange={e => setUrl(e.target.value)} style={{ ...inp, borderColor: url && !isSafeHttpUrl(url) ? '#E24B4A' : c.border }} aria-label="Tautan bukti" />
            <input value={keterangan} placeholder="Keterangan singkat (opsional)" maxLength={500} onChange={e => setKeterangan(e.target.value)} style={inp} aria-label="Keterangan bukti" />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <PrimaButton menulis variant="purple" size="sm" disabled={mengirim} onClick={() => void tambah()}>{mengirim ? 'Menyimpan…' : '+ Tambah bukti'}</PrimaButton>
          </div>
        </div>
      ) : <div style={{ fontSize: 12, color: c.sub }}>Batas {MAKS_BUKTI} bukti per item tercapai.</div>}
    </div>
  );
}

// Tata letak saja; warna tetap sebaris (tema dari induk). ≤ 760 px: daftar kiri diganti
// tombol ‹ › di kepala, kartu item pindah ke atas jadi satu blok ringkas (§4.4).
const MI_CSS = `
.bba-mi-kotak { border-radius: 14px; width: min(1100px, 96vw); height: min(720px, 90vh); display: flex; flex-direction: column; overflow: hidden; }
.bba-mi-badan { flex: 1; min-height: 0; display: grid; grid-template-columns: 230px 250px minmax(0, 1fr); }
.bba-mi-badan.tanpa-daftar { grid-template-columns: 250px minmax(0, 1fr); }
.bba-mi-daftar { display: flex; flex-direction: column; min-height: 0; }
.bba-mi-kartu { padding: 14px; overflow: auto; min-height: 0; }
.bba-mi-kanan { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.bba-mi-pager { display: none; }
.bba-mi-kv { display: flex; justify-content: space-between; gap: 10px; padding: 6px 0; font-size: 12px; }
.bba-mi-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.bba-mi-ref-a { display: grid; grid-template-columns: 130px minmax(0, 1fr) 140px; gap: 6px; }
.bba-mi-ref-b { display: grid; grid-template-columns: minmax(0, 1fr) 140px auto; gap: 6px; }
@media (max-width: 760px) {
  .bba-mi-kotak { width: 100%; height: 94vh; }
  .bba-mi-badan, .bba-mi-badan.tanpa-daftar { display: flex; flex-direction: column; overflow: auto; }
  .bba-mi-daftar { display: none; }
  .bba-mi-pager { display: inline-flex; }
  /* flex-shrink 0: tanpa itu kartu menyusut di bawah tinggi isinya begitu tab memanjang, lalu tertimpa bilah tab. */
  .bba-mi-kartu { border-right: none !important; overflow: visible; padding: 10px 14px; flex-shrink: 0; }
  .bba-mi-kartu-isi { display: flex; flex-wrap: wrap; gap: 4px 14px; }
  .bba-mi-kartu-isi .bba-mi-kv { border-bottom: none !important; padding: 0; gap: 6px; }
  .bba-mi-kanan { min-height: auto; flex-shrink: 0; }
  .bba-mi-grid2 { grid-template-columns: 1fr; }
  .bba-mi-ref-a, .bba-mi-ref-b { grid-template-columns: 1fr 1fr; }
  .bba-mi-ref-a > :nth-child(2), .bba-mi-ref-b > :first-child { grid-column: 1 / -1; }
}
`;
