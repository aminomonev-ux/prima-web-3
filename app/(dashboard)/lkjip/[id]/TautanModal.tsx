'use client';
// Modal tabel tertaut LKJIP — sumber + setelan, pemetaan kolom, baris yang tampil, pratinjau.
// Konsep: docs/konsep/lkjip/CONCEPT-lkjip-tabel-tertaut.md. Berhenti di FORM: modal hanya menyusun payload
// baru lewat `onTerapkan`; yang menulis ke server tetap TabelEditor (simpan blok biasa).

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, ChevronDown, ChevronLeft, ChevronRight, RefreshCw, Sparkles } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import { confirmDialog, promptDialog } from '@/components/ui/ConfirmDialog';
import { toast } from 'sonner';
import { fetchJson } from '@/lib/shared/api';
import { waktuSekarangWIB } from '@/lib/shared/waktu-wib';
import { DAFTAR_SUMBER, URUTAN_SUMBER, type IdSumber } from '@/lib/lkjip/sumber';
import { tahunRenaksiSah, tahunRenaksiTerdekat, PESAN_TAHUN_RENAKSI } from '@/lib/lkjip/sumber/renaksi-cetak';
import { GagalTarik } from '@/lib/lkjip/sumber/umum';
import { DAFTAR_TEMPLAT, bacaCacheTemplat, simpanCacheTemplat, templatDariPresetServer, type KolomTemplat, type TemplatTabel } from '@/lib/lkjip/sumber/templat';
import { templatDariSalinan, centangAwalSalinan, LEWAT_BATAS_KOLOM, type SalinanModul } from '@/lib/lkjip/salinan-modul';
import { BATAS_KOLOM_TABEL } from '@/lib/lkjip/tabel';
import {
  bangunBadan, pasangBadan, periksaRumusKolom, petakanRumusKolom, formatBawaan, jumlahBarisKepala, pesanLewatBatas, jumlahIsianTangan, judulIkutSetelan, kunciSumberIsi, BATAS_KOLOM, petakanTimpaan,
  pasanganCocokBawaan, kunciCocokHilang, cocokSetelahGantiSumber, potongRingkas,
  type IsiKolom, type KolomTaut, type KolomSumber, type PayloadTabel, type Tautan, type FormatKolom, type SumberKedua, type Timpaan, type GayaBarisTaut,
} from '@/lib/lkjip/tautan';
import {
  displayValue, buildTableMeta, colLabel, pastikanKepalaSel, namaKolomDariKepala, letakAwal, rapikanLetak, selMilikKolom,
  sisipKolom, hapusKolom as hapusKolomTabel, tukarKolomSel, kolomSegabung, kepalaBertingkat, type TabelCell, type TabelAlign, type BentukTabel,
} from '@/lib/lkjip/tabel';
import SetelanSumber, { type HasilSetelan } from './SetelanSumber';
import KisiKepala from './KisiKepala';
import { TAUT_CSS } from './taut-css';

interface Props {
  payload: PayloadTabel;
  tahunDokumen: number;
  onTerapkan: (p: PayloadTabel) => void;
  onTutup: () => void;
  /** Dibuka dari tempelan "Salin ke LKJIP": sumber, setelan, dan kolom diisi seperti tabel modulnya. */
  salinan?: SalinanModul;
}

/**
 * `tanganAsal`: isian tangan kolom ini saat modal dibuka — kembali kalau isinya diganti lalu dipilih tangan lagi.
 * `nama`: nama kolom lama — hanya cadangan kalau kolomnya tak punya sel judul. JUDUL kolom tinggal
 * di kisi kepala (E4: satu judul, satu tempat), bukan di sini.
 */
type KolomForm = { nama: string; taut: KolomTaut | null; align: TabelAlign; lebar?: number; asal: number | null; tanganAsal?: Record<string, string> };
/** Kolom + kisi kepala + letak judul tiap kolom — selalu diubah BERSAMA supaya tak pernah tidak sejajar. */
type BentukModal = { kolom: KolomForm[]; kepala: TabelCell[][]; letak: (number | null)[] };
type HasilModal = HasilSetelan;

const LEBAR_BAWAAN = 140;
const judulBawaan = (s: string) => s.trim() === '' || /^Kolom \d+$/.test(s.trim());
const alignJenis = (k: KolomSumber | undefined): TabelAlign => (k && k.jenis !== 'teks' ? 'right' : 'left');
const BARIS_PRATINJAU = 25;

/** Tabel yang belum diisi apa pun (kepala cuma judul bawaan "Kolom N") — boleh diberi kolom bawaan sumber. */
function tabelKosong(p: PayloadTabel): boolean {
  const pk = pastikanKepalaSel(p);
  const hr = jumlahBarisKepala(pk);
  return hr <= 1 && pk.kolom.every(judulBawaan)
    && pk.rows.slice(0, hr).every(r => r.every(c => judulBawaan(c.v)))
    && pk.rows.slice(hr).every(r => r.every(c => !c.v.trim()));
}

const kepalaSatuBaris = (judul: string[]): TabelCell[][] => [judul.map(v => ({ v }))];
const bentukKepala = (b: BentukModal): BentukTabel =>
  ({ rows: b.kepala, kolom: b.kolom.map(k => k.nama), align: b.kolom.map(k => k.align), colWidths: b.kolom.map(k => k.lebar ?? LEBAR_BAWAAN), headerRows: b.kepala.length });
const judulKolom = (b: BentukModal, i: number): string => { const r = b.letak[i]; return r == null ? '' : b.kepala[r]?.[i]?.v ?? ''; };
/** Judul kolom ditulis ke SEL miliknya di kisi kepala. Kolom yang tertutup gabungan tak punya sel → dibiarkan. */
function denganJudul(b: BentukModal, i: number, v: string): BentukModal {
  const r = b.letak[i];
  if (r == null) return b;
  return { ...b, kepala: b.kepala.map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === i ? { ...cell, v } : cell)) : row)) };
}
/** T4: rumus kolom mengikuti kolomnya saat dipindah/dihapus (`peta[lama]` = indeks baru, null = dihapus). */
const petakanRumus = (ks: KolomForm[], peta: (number | null)[]): KolomForm[] =>
  ks.map(k => (k.taut?.isi.jenis === 'rumus' ? { ...k, taut: { ...k.taut, isi: { jenis: 'rumus' as const, ekspresi: petakanRumusKolom(k.taut.isi.ekspresi, peta) } } } : k));
function ikutSetelan(b: BentukModal, lama: readonly KolomSumber[], baru: readonly KolomSumber[]): BentukModal {
  const sebelum = b.kolom.map((k, i) => ({ judul: judulKolom(b, i), taut: k.taut }));
  const sesudah = judulIkutSetelan(sebelum, lama, baru);
  if (sesudah === sebelum) return b;
  return sesudah.reduce((acc, k, i) => (k.judul === sebelum[i].judul ? acc : denganJudul(acc, i, k.judul)), b);
}

function bentukAwal(p: PayloadTabel, sumberId: IdSumber, setelan: Record<string, unknown>): BentukModal {
  const katalog = DAFTAR_SUMBER[sumberId].kolom(setelan);
  const perKunci = new Map(katalog.map(k => [k.kunci, k]));
  if (!p.tautan && tabelKosong(p)) {
    const kunci = DAFTAR_SUMBER[sumberId].kolomBawaan(setelan);
    const judul = kunci.map(k => perKunci.get(k)?.label ?? k);
    return {
      kolom: kunci.map((k, i) => ({ nama: judul[i], taut: { isi: { jenis: 'sumber', kunci: k } }, align: alignJenis(perKunci.get(k)), asal: null })),
      kepala: kepalaSatuBaris(judul), letak: kunci.map(() => 0),
    };
  }
  // E1: kepala selalu berupa sel — tabel lama ber-headerRows 0 dapat 1 baris kepala berisi nama kolom.
  const pk = pastikanKepalaSel(p);
  const hr = jumlahBarisKepala(pk);
  const kepala = hr > 0 ? pk.rows.slice(0, hr).map(r => r.map(c => ({ ...c }))) : kepalaSatuBaris(p.kolom);
  const letak = letakAwal(kepala, p.kolom);
  if (p.tautan) {
    return {
      kolom: p.kolom.map((nama, i) => {
        const taut = p.tautan!.kolom[i] ?? null;
        return {
          nama, taut, align: (p.align[i] as TabelAlign) ?? 'left', lebar: p.colWidths?.[i], asal: i,
          tanganAsal: taut?.isi.jenis === 'tangan' ? taut.isi.nilai : undefined,
        };
      }),
      kepala, letak,
    };
  }
  // Tabel yang sudah dibentuk sendiri: kepalanya dipertahankan, isinya ditebak dari judul
  // yang sama persis dengan judul kolom sumber — sisanya dipilih orangnya.
  const perJudul = new Map(katalog.map(k => [k.label.trim().toLowerCase(), k]));
  return {
    kolom: p.kolom.map((nama, i) => {
      const cocok = perJudul.get(nama.trim().toLowerCase());
      return {
        nama, taut: cocok ? { isi: { jenis: 'sumber', kunci: cocok.kunci } } : null,
        align: (p.align[i] as TabelAlign) ?? 'left', lebar: p.colWidths?.[i], asal: i,
      };
    }),
    kepala, letak,
  };
}

const nilaiIsi = (t: KolomTaut | null): string =>
  !t ? '' : t.isi.jenis === 'sumber' ? `s:${t.isi.kunci}` : t.isi.jenis === 'sumber2' ? `d:${t.isi.kunci}` : t.isi.jenis;
/** Satu kolom boleh diisi maksimal 4 kolom sumber (kunci utama + 3 tambahan). */
const BATAS_GABUNG_KOLOM = 4;

/** `kunciLain` kosong disimpan sebagai tak-ada kunci, supaya payload tidak membawa kunci hampa. */
function denganKunciLain(isi: Extract<IsiKolom, { jenis: 'sumber' }>, kunciLain: string[]): IsiKolom {
  const bersih = kunciLain.filter((x, i, a) => !!x && a.indexOf(x) === i);
  return bersih.length ? { jenis: 'sumber', kunci: isi.kunci, kunciLain: bersih } : { jenis: 'sumber', kunci: isi.kunci };
}

/** Ganti sumber: kolom lain yang tidak ada di katalog baru dibuang, kunci utama yang hilang melepas tautan. */
function tanpaKunciHilang(k: KolomForm, katalog: Set<string>): KolomForm {
  const isi = k.taut?.isi;
  if (!isi || isi.jenis !== 'sumber') return k;
  if (!katalog.has(isi.kunci)) return { ...k, taut: null };
  const kunciLain = (isi.kunciLain ?? []).filter(x => katalog.has(x));
  if (kunciLain.length === (isi.kunciLain ?? []).length) return k;
  return { ...k, taut: { ...k.taut!, isi: denganKunciLain(isi, kunciLain) } };
}

type OpsiPilih = { value: string; label: string; grup: string };

/** Pemilih kolom dengan kotak cari + navigasi panah; popup dipasang ke body (fixed) supaya tak terpotong area gulir. */
function PilihCari({ nilai, opsi, onPilih, ariaLabel }: {
  nilai: string; opsi: OpsiPilih[]; onPilih: (v: string) => void; ariaLabel: string;
}) {
  const [buka, setBuka] = useState(false);
  const [cari, setCari] = useState('');
  const [sorot, setSorot] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; maxHeight: number } | null>(null);
  const wadah = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const daftarRef = useRef<HTMLDivElement>(null);
  const terpilih = opsi.find(o => o.value === nilai);
  const q = cari.trim().toLowerCase();
  const tersaring = q ? opsi.filter(o => o.label.toLowerCase().includes(q)) : opsi;

  function hitungPosisi() {
    const b = btnRef.current;
    if (!b) return;
    const r = b.getBoundingClientRect();
    const lebar = Math.min(320, Math.max(220, r.width), innerWidth - 16);
    const left = Math.min(Math.max(8, r.left), Math.max(8, innerWidth - lebar - 8));
    const ruangBawah = innerHeight - r.bottom - 12;
    const ruangAtas = r.top - 12;
    const keAtas = ruangBawah < 200 && ruangAtas > ruangBawah;
    const maxHeight = Math.max(120, Math.min(300, keAtas ? ruangAtas : ruangBawah));
    const top = keAtas ? Math.max(8, r.bottom - 4 - maxHeight) : Math.min(innerHeight - 8 - maxHeight, r.bottom + 4);
    setPos({ left, top, width: lebar, maxHeight });
  }

  function pilihDanTutup(v: string) {
    onPilih(v);
    setBuka(false);
  }

  useEffect(() => {
    if (!buka) return;
    const diLuar = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!wadah.current?.contains(t) && !popRef.current?.contains(t)) setBuka(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setBuka(false); } };
    const posisi = () => hitungPosisi();
    document.addEventListener('pointerdown', diLuar);
    document.addEventListener('keydown', esc, true);
    window.addEventListener('resize', posisi);
    window.addEventListener('scroll', posisi, true);
    return () => {
      document.removeEventListener('pointerdown', diLuar);
      document.removeEventListener('keydown', esc, true);
      window.removeEventListener('resize', posisi);
      window.removeEventListener('scroll', posisi, true);
    };
  }, [buka]);

  useEffect(() => {
    if (!buka || !pos) return;
    const el = daftarRef.current?.querySelector<HTMLElement>(`[data-idx="${sorot}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [buka, pos, sorot]);

  function bukaDaftar() {
    hitungPosisi();
    const i = tersaring.findIndex(o => o.value === nilai);
    setCari('');
    setSorot(i >= 0 ? i : 0);
    setBuka(b => !b);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSorot(s => Math.min(s + 1, Math.max(0, tersaring.length - 1))); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSorot(s => Math.max(s - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); const o = tersaring[Math.min(sorot, tersaring.length - 1)]; if (o) pilihDanTutup(o.value); }
  }

  const grup = new Map<string, OpsiPilih[]>();
  for (const o of tersaring) {
    const daftar = grup.get(o.grup) ?? [];
    daftar.push(o);
    grup.set(o.grup, daftar);
  }
  // Indeks tiap opsi mengikuti urutan datar `tersaring` supaya sorotan keyboard sejajar dengan Enter.
  const indeksOpsi = new Map(tersaring.map((o, i) => [o, i]));
  return (
    <div className="lk-pilih" ref={wadah}>
      <button type="button" ref={btnRef} className="lk-pilih-btn" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={buka}
        onClick={bukaDaftar}>
        <span>{terpilih?.label ?? '— Pilih —'}</span>
        <ChevronDown size={12} />
      </button>
      {buka && pos && createPortal(
        <div className="lk-pilih-pop" ref={popRef} style={{ left: pos.left, top: pos.top, width: pos.width, maxHeight: pos.maxHeight }}>
          <input className="lk-pilih-cari" role="combobox" aria-expanded="true" aria-controls="lk-pilih-daftar" autoFocus value={cari} placeholder="Cari kolom…" aria-label={`Cari: ${ariaLabel}`}
            aria-activedescendant={tersaring[sorot] ? `lk-pilih-opsi-${indeksOpsi.get(tersaring[sorot])}` : undefined}
            onChange={e => { setCari(e.target.value); setSorot(0); }} onKeyDown={onKeyDown} />
          <div id="lk-pilih-daftar" className="lk-pilih-daftar" role="listbox" aria-label={ariaLabel} ref={daftarRef}>
            {[...grup.entries()].map(([nama, daftar]) => (
              <div key={nama}>
                {nama && <div className="lk-pilih-grup">{nama}</div>}
                {daftar.map(o => {
                  const i = indeksOpsi.get(o) ?? 0;
                  return (
                    <button type="button" key={o.value} id={`lk-pilih-opsi-${i}`} data-idx={i} role="option" aria-selected={o.value === nilai}
                      className={`lk-pilih-opsi${o.value === nilai ? ' aktif' : ''}${i === sorot ? ' sorot' : ''}`}
                      onPointerEnter={() => setSorot(i)}
                      onClick={() => pilihDanTutup(o.value)}>
                      {o.label}
                    </button>
                  );
                })}
              </div>
            ))}
            {tersaring.length === 0 && <div className="lk-pilih-kosong">Tidak ada kolom yang cocok.</div>}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

export default function TautanModal({ payload, tahunDokumen, onTerapkan, onTutup, salinan }: Props) {
  const awalSumber: IdSumber = payload.tautan?.sumber ?? 'kinerja-rekap';
  const [sumberId, setSumberId] = useState<IdSumber>(awalSumber);
  const [setelan, setSetelan] = useState<Record<string, unknown>>(
    () => DAFTAR_SUMBER[awalSumber].setelan(payload.tautan?.setelan, tahunDokumen));
  // Beberapa onUbah dalam satu event (mis. "Kosongkan semua" fokus) wajib menumpuk, bukan saling menimpa.
  const setelanRef = useRef(setelan);
  const tulisSetelan = (s: Record<string, unknown>) => { setelanRef.current = s; setSetelan(s); };
  const [bentuk, setBentuk] = useState<BentukModal>(
    () => bentukAwal(payload, awalSumber, DAFTAR_SUMBER[awalSumber].setelan(payload.tautan?.setelan, tahunDokumen)));
  const { kolom, kepala, letak } = bentuk;
  const [sembunyi, setSembunyi] = useState<string[]>(payload.tautan?.sembunyi ?? []);
  const [tebalInduk, setTebalInduk] = useState(payload.tautan?.tebalInduk ?? true);
  const [tampilkanAngkaTujuan, setTampilkanAngkaTujuan] = useState(payload.tautan?.tampilkanAngkaTujuan === true);
  const [timpaan, setTimpaan] = useState<Timpaan | undefined>(payload.tautan?.timpaan);
  const [gayaBaris, setGayaBaris] = useState<GayaBarisTaut | undefined>(payload.tautan?.gayaBaris);
  const [hasil, setHasil] = useState<HasilModal | null>(null);
  // Sumber kedua: kolom dari modul lain yang barisnya dicocokkan (nama program atau kolom pilihan).
  const [kedua, setKedua] = useState<SumberKedua | null>(payload.tautan?.sumberKedua ?? null);
  const [hasil2, setHasil2] = useState<HasilModal | null>(null);
  const [ditarikDengan, setDitarikDengan] = useState('');
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState('');
  const [judulTemplat, setJudulTemplat] = useState('');
  const [templatAktif, setTemplatAktif] = useState<TemplatTabel | null>(null);
  const [templatPengguna, setTemplatPengguna] = useState<TemplatTabel[]>(() => bacaCacheTemplat());
  const [templatSibuk, setTemplatSibuk] = useState(false);
  // Keadaan saat modal DIBUKA — tidak ikut berubah selama modal terbuka.
  const [kosongAwal] = useState(() => tabelKosong(payload) && !payload.tautan);
  const [dilipat, setDilipat] = useState<Record<string, boolean>>({});
  const [lipatPratinjau, setLipatPratinjau] = useState(false);

  const sumber = DAFTAR_SUMBER[sumberId];
  const tahunSalah = sumberId === 'renaksi-cetak' && !tahunRenaksiSah(Number(setelan.tahun));
  const katalog = hasil?.kolom ?? sumber.kolom(setelan);
  const perKunci = useMemo(() => new Map(katalog.map(k => [k.kunci, k])), [katalog]);
  const grupKatalog = useMemo(() => {
    const g = new Map<string, KolomSumber[]>();
    for (const k of katalog) { const n = k.grup ?? 'Kolom'; g.set(n, [...(g.get(n) ?? []), k]); }
    return [...g.entries()];
  }, [katalog]);

  const katalog2 = useMemo(
    () => hasil2?.kolom ?? (kedua ? DAFTAR_SUMBER[kedua.sumber].kolom(kedua.setelan) : []),
    [hasil2, kedua],
  );
  const grupKatalog2 = useMemo(() => {
    const g = new Map<string, KolomSumber[]>();
    for (const k of katalog2) { const n = k.grup ?? 'Kolom'; g.set(n, [...(g.get(n) ?? []), k]); }
    return [...g.entries()];
  }, [katalog2]);

  const sidikSetelan = JSON.stringify([sumberId, setelan, kedua]);
  const basi = hasil !== null && ditarikDengan !== sidikSetelan;

  // Argumen eksplisit untuk templat: state sumber/setelan yang baru disetel belum berlaku di klik yang sama.
  async function tarik(id: IdSumber = sumberId, s: Record<string, unknown> = setelan, k2: SumberKedua | null = kedua) {
    setMemuat(true); setGalat('');
    try {
      const h = await DAFTAR_SUMBER[id].tarik(s, url => fetchJson<unknown>(url), tahunDokumen);
      setHasil(h);
      // Sumber kedua ikut ditarik: kolomnya harus bernilai baru sebelum Perbarui/Masukkan.
      setHasil2(k2 ? await DAFTAR_SUMBER[k2.sumber].tarik(k2.setelan, url => fetchJson<unknown>(url), tahunDokumen) : null);
      setDitarikDengan(JSON.stringify([id, s, k2]));
    } catch (e) {
      setHasil2(null);
      setHasil(null);
      setGalat(e instanceof GagalTarik ? e.message : 'Gagal menarik data. Coba lagi.');
    } finally { setMemuat(false); }
  }
  // Atur Bentuk tabel yang sudah tertaut: langsung tarik, supaya pratinjaunya angka terbaru.
  const sudahTarikAwal = useRef(false);
  useEffect(() => {
    if (payload.tautan && !sudahTarikAwal.current) { sudahTarikAwal.current = true; void tarik(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sekali saat modal dibuka
  }, []);

  const tutupRef = useRef<() => void>(() => {});
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') tutupRef.current(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, []);
  useEffect(() => {
    let batal = false;
    fetchJson<unknown>('/api/lkjip/preset?jenis=templat')
      .then(j => {
        if (batal || !j.ok) return;
        const rows = ((j as { rows?: { id: number; nama: string; sumber: string; data: Record<string, unknown> }[] }).rows ?? []);
        const daftar = rows.map(templatDariPresetServer).filter((t): t is TemplatTabel => t !== null);
        setTemplatPengguna(daftar);
        simpanCacheTemplat(daftar);
      })
      .catch(() => { /* pakai cache peramban bila server tidak terjangkau */ });
    return () => { batal = true; };
  }, []);

  function gantiSumber(id: IdSumber) {
    if (id === sumberId) return;
    const setelanBaru = DAFTAR_SUMBER[id].setelan(undefined, tahunDokumen);
    const kolomBaru = DAFTAR_SUMBER[id].kolom(setelanBaru);
    const katalogBaru = new Set(kolomBaru.map(k => k.kunci));
    // Kunci pencocok milik sumber lama tidak ada di katalog baru — diganti pasangan bawaannya.
    setTemplatAktif(null);
    setKedua(k => (k ? { ...k, cocok: cocokSetelahGantiSumber(k.cocok, kolomBaru, DAFTAR_SUMBER[k.sumber].kolom(k.setelan)) } : k));
    setSumberId(id);
    tulisSetelan(setelanBaru);
    setHasil(null); setGalat(''); setSembunyi([]);
    setBentuk(b => (kosongAwal
      ? bentukAwal({ ...payload, tautan: undefined }, id, setelanBaru)
      : { ...b, kolom: b.kolom.map(k => tanpaKunciHilang(k, katalogBaru)) }));
  }

  /** Tahun templat: tahun sah bila ada; kalau tidak, tahun dokumen — dijepit dulu untuk sumber Renaksi. */
  function tahunTemplat(id: IdSumber, st: Record<string, unknown>): number {
    const th = Number(st.tahun);
    if (Number.isFinite(th) && th > 0 && (id !== 'renaksi-cetak' || tahunRenaksiSah(th))) return th;
    return id === 'renaksi-cetak' ? tahunRenaksiTerdekat(tahunDokumen) : tahunDokumen;
  }
  /** Templat dan tempelan dari modul mengisi form lewat satu jalan — berhenti di form, yang menulis tetap Masukkan (L78). */
  function bentukTemplat(t: TemplatTabel, s: Record<string, unknown>): BentukModal {
    const kolomT: KolomTemplat[] = t.kolomUntuk ? t.kolomUntuk(s, tahunDokumen) : t.kolom;
    const kelompok = t.kelompokUntuk ? t.kelompokUntuk(s, tahunDokumen) : t.kelompok;
    const { kepala: kp, letak: lt } = kepalaBertingkat(kolomT.map(k => k.judul), kelompok);
    return {
      kolom: kolomT.map(k => ({ nama: k.judul, taut: k.taut, align: k.align, asal: null })),
      kepala: kp, letak: lt,
    };
  }
  function terapkanTemplat(t: TemplatTabel, s: Record<string, unknown>, judul: string, tarikUlang: boolean) {
    setSumberId(t.sumber); tulisSetelan(s); setSembunyi([]); setTebalInduk(true);
    setTampilkanAngkaTujuan(false);
    setTimpaan(undefined); setGayaBaris(undefined); setTemplatAktif(t);
    const k2 = t.sumberKedua
      ? { ...t.sumberKedua, setelan: DAFTAR_SUMBER[t.sumberKedua.sumber].setelan({ ...t.sumberKedua.setelan, tahun: tahunTemplat(t.sumberKedua.sumber, t.sumberKedua.setelan) }, tahunDokumen) }
      : null;
    setKedua(k2); setHasil2(null);
    // Templat berkepala bertingkat (Tahap B): judul kelompok di baris 1, judul kolom di baris 2.
    setBentuk(bentukTemplat(t, s));
    setJudulTemplat(judul);
    if (tarikUlang) void tarik(t.sumber, s, k2);
  }
  async function bolehGantiTemplat(t: TemplatTabel): Promise<boolean> {
    if (kosongAwal && !payload.tautan) return true;
    return confirmDialog({
      title: `Pakai templat "${t.label}"?`,
      message: `Sumber, setelan, dan kolom tabel ini diganti dengan templat tersebut. Isi tabel baru berubah setelah menekan Masukkan; isian tangan yang kolomnya hilang ikut terbuang.`,
      confirmLabel: 'Pakai templat', variant: 'warning',
    });
  }
  async function pakaiTemplat(t: TemplatTabel) {
    if (!(await bolehGantiTemplat(t))) return;
    const tahun = tahunTemplat(t.sumber, t.setelan);
    terapkanTemplat(t, DAFTAR_SUMBER[t.sumber].setelan({ ...t.setelan, tahun }, tahunDokumen), `${t.label} Tahun ${tahun}`, true);
  }
  async function pakaiTemplatPengguna(t: TemplatTabel) {
    if (!(await bolehGantiTemplat(t))) return;
    const tahun = tahunTemplat(t.sumber, t.setelan);
    const s = DAFTAR_SUMBER[t.sumber].setelan({ ...t.setelan, tahun }, tahunDokumen);
    terapkanTemplat(t, s, `${t.label} Tahun ${tahun}`, true);
  }
  async function simpanTemplatIni() {
    if (!lengkap || templatSibuk) return;
    const nama = await promptDialog({
      title: 'Simpan templat', message: 'Templat menyimpan sumber, setelan, dan kolom tabel ini di server — bisa dipakai Anda di perangkat lain dan pengguna LKJIP lain.',
      label: 'Nama templat', placeholder: 'mis. Rekap Anggaran Semester',
      minLength: 2, maxLength: 80, confirmLabel: 'Simpan',
    });
    if (!nama) return;
    const kolomT: KolomTemplat[] = kolom.map((k, i) => ({
      judul: judulKolom(bentuk, i).trim() || k.nama,
      align: k.align === 'center' || k.align === 'right' ? k.align : 'left', taut: k.taut!,
    }));
    setTemplatSibuk(true);
    try {
      const r = await fetchJson<unknown>('/api/lkjip/preset', {
        method: 'POST', body: JSON.stringify({
          jenis: 'templat', nama: nama.trim(), sumber: sumberId,
          data: { setelan: setelanRef.current, kolom: kolomT, ...(kedua ? { sumberKedua: kedua } : {}) },
        }),
      });
      if (!r.ok) { toast.error(r.message || 'Gagal menyimpan templat'); return; }
      const p = (r as { preset?: { id: number; nama: string; sumber: string; data: Record<string, unknown> } }).preset;
      if (p) {
        const baru = templatDariPresetServer(p);
        if (baru) {
          const daftar = [baru, ...templatPengguna.filter(t => t.id !== baru.id)];
          setTemplatPengguna(daftar); simpanCacheTemplat(daftar);
        }
      }
      toast.success('Templat disimpan di server.');
    } catch { toast.error('Gagal terhubung ke server'); }
    finally { setTemplatSibuk(false); }
  }
  async function hapusTemplat(id: string) {
    if (templatSibuk) return;
    setTemplatSibuk(true);
    try {
      const r = await fetchJson<unknown>(`/api/lkjip/preset?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!r.ok) { toast.error(r.message || 'Gagal menghapus templat'); return; }
      const daftar = templatPengguna.filter(t => t.id !== id);
      setTemplatPengguna(daftar); simpanCacheTemplat(daftar);
      toast.info('Templat dihapus dari server.');
    } catch { toast.error('Gagal terhubung ke server'); }
    finally { setTemplatSibuk(false); }
  }

  // Tempelan "Salin ke LKJIP": setelan apa adanya dari layar modul (tahunnya juga), kolom dicentang.
  const [centang, setCentang] = useState<boolean[] | null>(null);
  function pasangSalinan(s: SalinanModul, aktif: boolean[], tarikUlang: boolean) {
    const st = DAFTAR_SUMBER[s.sumber].setelan(s.setelan, tahunDokumen);
    setCentang(aktif);
    terapkanTemplat(templatDariSalinan(s, DAFTAR_SUMBER[s.sumber].kolom(st), aktif), st, s.judul, tarikUlang);
  }
  const sudahSalinan = useRef(false);
  useEffect(() => {
    if (salinan && !sudahSalinan.current) { sudahSalinan.current = true; pasangSalinan(salinan, centangAwalSalinan(salinan), true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sekali saat modal dibuka dari tempelan
  }, []);
  const jumlahCentang = centang?.filter(Boolean).length ?? 0;

  const ubahKolom = (i: number, f: (k: KolomForm) => KolomForm) => setBentuk(b => ({ ...b, kolom: b.kolom.map((k, j) => (j === i ? f(k) : k)) }));
  function pilihIsi(i: number, nilai: string) {
    setTemplatAktif(null);
    setBentuk(b => {
      const k = b.kolom[i];
      const judul = judulKolom(b, i);
      const pasang = (taut: KolomTaut | null, judulBaru?: string, align?: TabelAlign) => {
        const nb = { ...b, kolom: b.kolom.map((x, j) => (j === i ? { ...x, taut, align: align ?? x.align } : x)) };
        return judulBaru === undefined ? nb : denganJudul(nb, i, judulBaru);
      };
      if (nilai === '') return pasang(null);
      if (nilai === 'nomor') return judulBawaan(judul) ? pasang({ isi: { jenis: 'nomor' } }, 'No', 'center') : pasang({ isi: { jenis: 'nomor' } });
      if (nilai === 'nomorTingkat') return judulBawaan(judul) ? pasang({ isi: { jenis: 'nomorTingkat' } }, 'No', 'center') : pasang({ isi: { jenis: 'nomorTingkat' } });
      if (nilai === 'rumus') return pasang({ isi: { jenis: 'rumus', ekspresi: k.taut?.isi.jenis === 'rumus' ? k.taut.isi.ekspresi : '' } });
      if (nilai === 'tangan') {
        const taut: KolomTaut = { isi: { jenis: 'tangan', nilai: k.tanganAsal ?? {} } };
        return judulBawaan(judul) ? pasang(taut, 'Keterangan', 'left') : pasang(taut);
      }
      const kunci = nilai.slice(2);
      if (nilai.startsWith('d:')) {
        const ks2 = katalog2.find(d => d.kunci === kunci);
        const taut: KolomTaut = { isi: { jenis: 'sumber2', kunci }, gabungSama: k.taut?.gabungSama };
        return judulBawaan(judul) || k.asal === null ? pasang(taut, ks2?.label ?? kunci, alignJenis(ks2)) : pasang(taut);
      }
      const ks = perKunci.get(kunci);
      // Gabungan kolom sumber tetap terbawa saat kolom utamanya diganti (mis. Program → Kegiatan).
      const kunciLain = k.taut?.isi.jenis === 'sumber' ? k.taut.isi.kunciLain : undefined;
      const taut: KolomTaut = { isi: { jenis: 'sumber', kunci, ...(kunciLain?.length ? { kunciLain } : {}) }, gabungSama: k.taut?.gabungSama, bertingkat: k.taut?.bertingkat };
      return judulBawaan(judul) || k.asal === null ? pasang(taut, ks?.label ?? kunci, alignJenis(ks)) : pasang(taut);
    });
  }
  const ubahTaut = (i: number, ubah: Partial<KolomTaut>) =>
    ubahKolom(i, k => (k.taut ? { ...k, taut: { ...k.taut, ...ubah } } : k));
  /** Kolom sumber tambahan: `ke` = urutan di `kunciLain`, `''` membuangnya. */
  const ubahKunciLain = (i: number, ke: number, kunci: string) => ubahKolom(i, k => {
    if (k.taut?.isi.jenis !== 'sumber') return k;
    const kunciLain = [...(k.taut.isi.kunciLain ?? [])];
    const pertama = kunciLain.filter(Boolean).length === 0;
    if (kunci) kunciLain[ke] = kunci; else kunciLain.splice(ke, 1);
    return { ...k, taut: { ...k.taut, ...(kunci && pertama ? { gabungSama: true } : {}), isi: denganKunciLain(k.taut.isi, kunciLain) } };
  });
  const tambahKunciLain = (i: number) => ubahKolom(i, k => {
    if (k.taut?.isi.jenis !== 'sumber') return k;
    const terpakai = new Set(kunciSumberIsi(k.taut.isi));
    const pilih = katalog.find(d => !terpakai.has(d.kunci));
    if (!pilih) return k;
    return { ...k, taut: { ...k.taut, gabungSama: true, isi: denganKunciLain(k.taut.isi, [...(k.taut.isi.kunciLain ?? []), pilih.kunci]) } };
  });
  // Kolom baru: judulnya ditaruh di sel miliknya di kisi kepala (§4.6).
  const tambahKolom = () => setBentuk(b => {
    if (b.kolom.length >= BATAS_KOLOM) return b;
    const n = b.kolom.length;
    const t = sisipKolom(bentukKepala(b), n, 1);
    const judul = `Kolom ${n + 1}`;
    return denganJudul({ kolom: [...b.kolom, { nama: judul, taut: null, align: 'left', asal: null }], kepala: t.rows, letak: [...b.letak, selMilikKolom(t.rows, t.rows.length, n)] }, n, judul);
  });
  // Gabungan judul yang terpotong terlihat langsung di kisi; rumus kolom lain ikut huruf barunya (T4).
  const hapusKolom = (i: number) => {
    if (kolom.length <= 1) return;
    const peta = kolom.map((_, c) => (c < i ? c : c === i ? null : c - 1));
    setTimpaan(tp => petakanTimpaan(tp, peta));
    setBentuk(b => {
      const t = hapusKolomTabel(bentukKepala(b), i, i);
      return { kolom: petakanRumus(b.kolom.filter((_, j) => j !== i), peta), kepala: t.rows, letak: rapikanLetak(t.rows, b.letak.filter((_, j) => j !== i)) };
    });
  };
  const geser = (i: number, arah: -1 | 1) => {
    const j = i + arah;
    if (j < 0 || j >= kolom.length) return;
    const peta = kolom.map((_, c) => (c === i ? j : c === j ? i : c));
    setTimpaan(tp => petakanTimpaan(tp, peta));
    setBentuk(b => {
      const ks = [...b.kolom]; [ks[i], ks[j]] = [ks[j], ks[i]];
      const lt = [...b.letak]; [lt[i], lt[j]] = [lt[j], lt[i]];
      const kp = tukarKolomSel(b.kepala, i, j, b.kolom.length);
      return { kolom: petakanRumus(ks, peta), kepala: kp, letak: rapikanLetak(kp, lt) };
    });
  };

  const lengkap = kolom.every(k => k.taut !== null);
  // Baris tangan ikut Atur Bentuk: isinya mengikuti kolom asalnya (kolom baru → kosong).
  const barisTangan = useMemo(() => (payload.tautan?.barisTangan ?? []).map(b => ({
    ...b, sel: kolom.map(k => (k.asal !== null && k.asal !== undefined ? b.sel[k.asal] ?? '' : '')),
  })), [payload.tautan?.barisTangan, kolom]);
  const resep = lengkap ? { kolom: kolom.map(k => k.taut!), sembunyi, tebalInduk, tampilkanAngkaTujuan, barisTangan, timpaan, gayaBaris, setelan } : null;
  const badan = useMemo(() => (hasil && resep
    ? bangunBadan(hasil, resep, hasil2 && kedua ? { hasil: hasil2, cocok: kedua.cocok } : null)
    : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `resep` lahir baru tiap render; isinya = kolom/sembunyi/tebalInduk/barisTangan/timpaan/gayaBaris/setelan
    [hasil, hasil2, kedua, kolom, sembunyi, tebalInduk, tampilkanAngkaTujuan, barisTangan, timpaan, gayaBaris, setelan]);

  const hr = kepala.length;
  // E2: nama kolom = judul di sel miliknya (grafik memilih seri lewat nama kolom).
  const dasar: PayloadTabel = {
    ...payload,
    judul: payload.judul.trim() ? payload.judul : judulTemplat,
    kolom: namaKolomDariKepala(kepala, hr, kolom.map(k => k.nama), letak),
    align: kolom.map(k => k.align),
    colWidths: kolom.map(k => k.lebar ?? LEBAR_BAWAAN),
    headerRows: hr,
    rows: kepala,
  };
  const rowsBaru = badan ? pasangBadan(dasar, badan) : null;

  const sidikSekarang = JSON.stringify([sumberId, setelan, kedua, bentuk, sembunyi, tebalInduk, tampilkanAngkaTujuan, timpaan, gayaBaris, barisTangan]);
  const sidikRef = useRef(sidikSekarang);
  useEffect(() => { sidikRef.current = sidikSekarang; });
  const [sidikAwal, setSidikAwal] = useState<string | null>(null);
  // Snapshot sesudah efek pembuka (templat/tempelan) selesai — bukan keadaan render pertama.
  useEffect(() => {
    const t = setTimeout(() => setSidikAwal(sidikRef.current), 0);
    return () => clearTimeout(t);
  }, []);
  const adaPerubahan = sidikAwal !== null && sidikSekarang !== sidikAwal;

  async function tutup() {
    if (memuat) return;
    if (adaPerubahan && !(await confirmDialog({
      title: 'Buang perubahan?',
      message: 'Perubahan sumber, setelan, kolom, atau pilihan baris yang belum dimasukkan akan hilang.',
      confirmLabel: 'Buang perubahan', variant: 'warning',
    }))) return;
    onTutup();
  }
  useEffect(() => { tutupRef.current = () => { void tutup(); }; });

  async function kembalikanTautan() {
    const t = payload.tautan;
    if (!t || !adaPerubahan) return;
    if (!(await confirmDialog({
      title: 'Kembalikan ke tautan tersimpan?',
      message: 'Perubahan sumber, setelan, dan kolom yang belum dimasukkan akan dibuang.',
      confirmLabel: 'Kembalikan', variant: 'warning',
    }))) return;
    const st = DAFTAR_SUMBER[t.sumber].setelan(t.setelan, tahunDokumen);
    const k2 = t.sumberKedua ?? null;
    setTemplatAktif(null);
    setSumberId(t.sumber);
    tulisSetelan(st);
    setBentuk(bentukAwal(payload, t.sumber, st));
    setSembunyi(t.sembunyi ?? []);
    setTebalInduk(t.tebalInduk ?? true);
    setTampilkanAngkaTujuan(t.tampilkanAngkaTujuan === true);
    setTimpaan(t.timpaan);
    setGayaBaris(t.gayaBaris);
    setKedua(k2);
    setHasil(null); setHasil2(null); setDitarikDengan(''); setGalat('');
    void tarik(t.sumber, st, k2);
  }

  const lompatSeksi = (id: string) => {
    setDilipat(d => (d[id] ? { ...d, [id]: false } : d));
    requestAnimationFrame(() => document.getElementById(`lk-taut-sec-${id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };
  const judulLipat = (id: string, isi: ReactNode) => (
    <button type="button" className="lk-taut-judul lk-taut-lipat" aria-expanded={!dilipat[id]}
      onClick={() => setDilipat(d => ({ ...d, [id]: !d[id] }))}>
      <span>{isi}</span>
      {dilipat[id] ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
    </button>
  );
  const opsiIsi = (): OpsiPilih[] => [
    { value: '', label: '— Isi dari… —', grup: '' },
    ...grupKatalog.flatMap(([grup, daftar]) => daftar.map(d => ({ value: `s:${d.kunci}`, label: d.label, grup }))),
    ...(kedua ? grupKatalog2.flatMap(([grup, daftar]) => daftar.map(d => ({ value: `d:${d.kunci}`, label: d.label, grup: `${DAFTAR_SUMBER[kedua.sumber].label} — ${grup}` }))) : []),
    { value: 'nomor', label: 'Nomor urut', grup: 'Lainnya' },
    { value: 'nomorTingkat', label: 'Nomor bertingkat (1, 1.1, …)', grup: 'Lainnya' },
    { value: 'rumus', label: 'Rumus (dari kolom lain)…', grup: 'Lainnya' },
    { value: 'tangan', label: 'Isian tangan (diketik sendiri)', grup: 'Lainnya' },
  ];
  const opsiKatalog = (daftar: KolomSumber[]): OpsiPilih[] =>
    daftar.map(d => ({ value: d.kunci, label: d.label, grup: d.grup ?? 'Kolom' }));
  const navSeksi: [string, string][] = [
    ...(!salinan ? [['templat', 'Templat'] as [string, string]] : []),
    ['sumber', '1. Sumber'], ['kedua', '1b. Sumber kedua'], ['kolom', '2. Kolom'],
    ...(hasil ? [['baris', '3. Baris'] as [string, string]] : []),
  ];

  const masalah: string[] = [];
  if (centang && jumlahCentang === 0) masalah.push('Centang minimal satu kolom dari tabel modul.');
  if (!hasil) masalah.push('Tarik datanya dulu.');
  else if (basi) masalah.push('Setelan sumber berubah — tarik ulang dulu.');
  else if (kedua && !hasil2) masalah.push('Sumber kedua belum ditarik — tekan Tarik Ulang.');
  if (!lengkap) masalah.push(`Kolom ${kolom.map((k, i) => (k.taut ? null : colLabel(i))).filter(Boolean).join(', ')} belum diberi isi.`);
  if (badan?.galatRumus.length) masalah.push(...badan.galatRumus.map(g => `Kolom ${colLabel(g.kolom)}: ${g.pesan}`));
  if (badan?.kolomHilang.length) masalah.push(`Kolom ${badan.kolomHilang.map(colLabel).join(', ')} menunjuk kolom sumber yang tidak ada lagi — pilih isinya lagi.`);
  if (kedua && hasil2) {
    const hilang = kunciCocokHilang(kedua.cocok, katalog, katalog2);
    if (hilang.length) masalah.push(`Kolom pencocok baris (${hilang.map(s => s === 'kunci1' ? `di ${DAFTAR_SUMBER[sumberId].label}` : `di ${DAFTAR_SUMBER[kedua.sumber].label}`).join(' dan ')}) tidak ada di sumbernya — pilih lagi di bagian “Cocokkan barisnya lewat”.`);
  }
  if (badan && !rowsBaru) masalah.push(pesanLewatBatas(badan.rows.length, hr));

  // Isian tangan yang kolomnya dihapus atau diganti isinya — ketikan orang, jadi ditanyakan dulu.
  const tanganHilang = (payload.tautan?.kolom ?? []).reduce((n, kt, i) => {
    const tetap = kolom.some(k => k.asal === i && k.taut?.isi.jenis === 'tangan');
    return tetap ? n : n + jumlahIsianTangan(kt);
  }, 0);

  async function masukkan() {
    if (!hasil || !badan || !rowsBaru || !resep || masalah.length) return;
    if (tanganHilang > 0 && !(await confirmDialog({
      title: 'Buang isian tangan?',
      message: `${tanganHilang} isian yang diketik di kolom isian tangan ikut hilang karena kolomnya dihapus atau isinya diganti.`,
      confirmLabel: 'Buang & masukkan', variant: 'warning',
    }))) return;
    const tautan: Tautan = {
      sumber: sumberId, setelan, ...(kedua ? { sumberKedua: kedua } : {}), kolom: resep.kolom, kunciBaris: badan.kunciBaris,
      sembunyi, tebalInduk, ...(kedua ? { tampilkanAngkaTujuan } : {}), ditarikPada: waktuSekarangWIB().slice(0, 16), ringkas: potongRingkas(hasil.ringkas), catatan: hasil.catatan,
      ...(barisTangan.length ? { barisTangan } : {}),
      ...(timpaan && Object.keys(timpaan).length ? { timpaan } : {}),
      ...(gayaBaris && Object.keys(gayaBaris).length ? { gayaBaris } : {}),
    };
    onTerapkan({ ...dasar, rows: rowsBaru, tautan });
  }

  const adaTebal = !!hasil?.baris.some(b => b.tebal);
  const adaTingkat = !!hasil?.baris.some(b => (b.indent ?? 0) > 0);
  const sembunyiSet = new Set(sembunyi);
  function setS(kunci: string, nilai: unknown) {
    const s = { ...setelanRef.current, [kunci]: nilai };
    if (templatAktif?.kolomUntuk && (kunci === 'multiTahun' || kunci === 'tahun')) {
      const sBaru = DAFTAR_SUMBER[sumberId].setelan(s, tahunDokumen);
      tulisSetelan(sBaru);
      setBentuk(bentukTemplat(templatAktif, sBaru));
      setSembunyi([]); setTimpaan(undefined); setGayaBaris(undefined);
      return;
    }
    tulisSetelan(s);
    setBentuk(b => ikutSetelan(b, sumber.kolom(setelan), sumber.kolom(s)));
  }
  // Tampilan yang punya kolom berbeda (Laporan, BLUD, PK) — tabel baru ikut kolom bawaannya.
  /**
   * Sumber kedua: sumbernya sendiri + setelan sendiri. Ganti sumber = setelan bawaannya, kolomnya dibiarkan
   * dan dilaporkan sebagai kolom hilang kalau kuncinya tidak ada lagi (pola yang sama dengan ganti sumber utama).
   */
  function pilihSumberKedua(id: string) {
    if (!id) { setKedua(null); setHasil2(null); return; }
    const s = id as IdSumber;
    setHasil2(null);
    setKedua(prev => {
      const setelanBaru = DAFTAR_SUMBER[s].setelan(prev?.sumber === s ? prev.setelan : undefined, tahunDokumen);
      return {
        sumber: s,
        setelan: setelanBaru,
        cocok: cocokSetelahGantiSumber(prev?.cocok ?? { jenis: 'program' }, katalog, DAFTAR_SUMBER[s].kolom(setelanBaru)),
      };
    });
  }
  function gantiTampilan(v: string) {
    const s = { ...setelanRef.current, tampilan: v };
    tulisSetelan(s); setSembunyi([]);
    if (kosongAwal) setBentuk(bentukAwal({ ...payload, tautan: undefined }, sumberId, s));
    else setBentuk(b => ikutSetelan(b, sumber.kolom(setelan), sumber.kolom(s)));
  }

  return (
    <div className="lk-modal-bg" onClick={() => { void tutup(); }}>
      <style>{TAUT_CSS}</style>
      <div className="lk-modal lk-taut" role="dialog" aria-label="Tabel dari modul" onClick={e => e.stopPropagation()}>
        <div className="lk-taut-head">
          <h3>Tabel dari Modul</h3>
          <button className="lk-taut-x" aria-label="Tutup" onClick={() => void tutup()} disabled={memuat}><X size={16} /></button>
        </div>

        <nav className="lk-taut-nav" aria-label="Lompat ke bagian modal">
          {navSeksi.map(([id, label]) => (
            <button key={id} type="button" onClick={() => lompatSeksi(id)}>{label}</button>
          ))}
        </nav>

        {badan && rowsBaru && (
          <div className="lk-taut-pratinjau-bungkus">
            <div className="lk-taut-pratinjau-kepala">
              <span className="lk-taut-judul">Pratinjau</span>
              <span className="lk-taut-ket">{rowsBaru.length} baris · {kolom.length} kolom</span>
              <button type="button" className="lk-taut-tambah" onClick={() => setLipatPratinjau(v => !v)}>
                {lipatPratinjau ? 'Tampilkan pratinjau' : 'Lipat pratinjau'}
              </button>
            </div>
            {!lipatPratinjau && <Pratinjau kolom={dasar.kolom} align={dasar.align as TabelAlign[]} headerRows={hr} rows={rowsBaru} />}
          </div>
        )}

        <div className="lk-taut-body">
          {salinan && centang && (
            <section id="lk-taut-sec-salinan" className="lk-taut-sec">
              {judulLipat('salinan', `Kolom dari tabel modul (${jumlahCentang} dari ${salinan.kolom.length} dipakai, paling banyak ${BATAS_KOLOM_TABEL})`)}
              {!dilipat.salinan && (
                <>
                  {salinan.kolom.length > BATAS_KOLOM_TABEL && <p className="lk-hint">{LEWAT_BATAS_KOLOM(salinan.kolom.length)}</p>}
                  <div className="lk-taut-centang">
                    {salinan.kolom.map((k, i) => (
                      <label key={`${k}-${i}`}>
                        <input type="checkbox" checked={centang[i]} disabled={memuat || (!centang[i] && jumlahCentang >= BATAS_KOLOM_TABEL)}
                          onChange={e => pasangSalinan(salinan, centang.map((c, j) => (j === i ? e.target.checked : c)), false)} />
                        {salinan.judulKolom?.[i] || DAFTAR_SUMBER[salinan.sumber].kolom(setelan).find(x => x.kunci === k)?.label || k}
                      </label>
                    ))}
                  </div>
                  <p className="lk-hint">Angkanya ditarik ulang dari modulnya dengan akses Anda, bukan diambil dari yang disalin. Kolom & baris masih bisa diubah sesudah dimasukkan.</p>
                </>
              )}
            </section>
          )}

          {!salinan && (
            <section id="lk-taut-sec-templat" className="lk-taut-sec">
              {judulLipat('templat', <><Sparkles size={12} style={{ display: 'inline', verticalAlign: '-0.125em' }} /> Mulai cepat dari templat</>)}
              {!dilipat.templat && (
                <>
                  {!kosongAwal && (
                    <p className="lk-hint">Tabel ini sudah berisi atau tertaut. Memilih templat mengganti sumber, setelan, dan kolomnya setelah Anda setujui — isi tabel baru berubah setelah Masukkan.</p>
                  )}
                  <div className="lk-taut-templat">
                    {DAFTAR_TEMPLAT.map(t => (
                      <button key={t.id} type="button" onClick={() => void pakaiTemplat(t)} disabled={memuat}>
                        <b>{t.label}</b><span>{t.keterangan}</span>
                      </button>
                    ))}
                  </div>
                  {templatPengguna.length > 0 && (
                    <>
                      <div className="lk-taut-judul" style={{ marginTop: 8 }}>Templat Pengguna <span className="lk-hint">(tersimpan di server, bisa dipakai semua pengguna LKJIP)</span></div>
                      <div className="lk-taut-templat">
                        {templatPengguna.map(t => (
                          <span key={t.id} style={{ display: 'inline-flex', gap: 4, alignItems: 'stretch' }}>
                            <button type="button" onClick={() => void pakaiTemplatPengguna(t)} disabled={memuat}>
                              <b>{t.label}</b><span>{DAFTAR_SUMBER[t.sumber].label} · {t.kolom.length} kolom</span>
                            </button>
                            <button type="button" className="lk-taut-tambah" aria-label={`Hapus templat ${t.label}`}
                              data-tooltip="Hapus templat ini dari server (pemilik atau Admin)" data-tooltip-pos="below"
                              onClick={() => void hapusTemplat(t.id)} disabled={memuat || templatSibuk}>×</button>
                          </span>
                        ))}
                      </div>
                    </>
                  )}
                  <p className="lk-hint">Templat mengisi sumber, setelan, dan kolom di bawah — semuanya masih bisa diubah sebelum dimasukkan.</p>
                </>
              )}
            </section>
          )}

          <section id="lk-taut-sec-sumber" className="lk-taut-sec">
            {judulLipat('sumber', '1. Sumber data')}
            {!dilipat.sumber && <SetelanSumber sumberId={sumberId} setelan={setelan} hasil={hasil} onSumber={gantiSumber} onUbah={setS} onTampilan={gantiTampilan} />}
          </section>

          <section id="lk-taut-sec-kedua" className="lk-taut-sec">
            {judulLipat('kedua', '1b. Sumber kedua (opsional) — kolom dari modul lain')}
            {!dilipat.kedua && (
              <>
                <div className="lk-taut-grid">
                  <label>Sumber kedua
                    <select value={kedua?.sumber ?? ''} onChange={e => pilihSumberKedua(e.target.value)}>
                      <option value="">— Tanpa sumber kedua —</option>
                      {URUTAN_SUMBER.filter(id => id !== sumberId).map(id => <option key={id} value={id}>{DAFTAR_SUMBER[id].label}</option>)}
                    </select>
                  </label>
                </div>
                {kedua && (
              <>
                <SetelanSumber sumberId={kedua.sumber} setelan={kedua.setelan} hasil={hasil2}
                  tanpaSumber
                  onSumber={pilihSumberKedua}
                  onUbah={(kunci, nilai) => setKedua(k => (k ? { ...k, setelan: { ...k.setelan, [kunci]: nilai } } : k))}
                  onTampilan={v => setKedua(k => (k ? { ...k, setelan: { ...k.setelan, tampilan: v } } : k))} />
                <div className="lk-taut-grid">
                  <label>Cocokkan barisnya lewat
                    <select value={kedua.cocok.jenis} onChange={e => setKedua(k => (k ? {
                      ...k,
                      cocok: e.target.value === 'program' ? { jenis: 'program' }
                        : e.target.value === 'indikator' ? { jenis: 'indikator' }
                        : { jenis: 'kolom', ...pasanganCocokBawaan(katalog, katalog2) },
                    } : k))}>
                      <option value="program">Nama program/kegiatan sesuai tingkat baris</option>
                      {kedua.sumber === 'kinerja-rekap' && <option value="indikator">Id indikator Renaksi (kelompok: Per Indikator Renaksi)</option>}
                      <option value="kolom">Kolom yang saya pilih (mis. Kode)</option>
                    </select>
                  </label>
                  {kedua.cocok.jenis === 'kolom' && (
                    <>
                      <div className="lk-taut-pilih">
                        <span className="lk-taut-ket">Kolom di {DAFTAR_SUMBER[sumberId].label}</span>
                        <PilihCari nilai={kedua.cocok.kunci1} opsi={opsiKatalog(katalog)} ariaLabel={`Kolom di ${DAFTAR_SUMBER[sumberId].label}`}
                          onPilih={v => setKedua(k => (k && k.cocok.jenis === 'kolom' ? { ...k, cocok: { ...k.cocok, kunci1: v } } : k))} />
                      </div>
                      <div className="lk-taut-pilih">
                        <span className="lk-taut-ket">Kolom di {DAFTAR_SUMBER[kedua.sumber].label}</span>
                        <PilihCari nilai={kedua.cocok.kunci2} opsi={opsiKatalog(katalog2)} ariaLabel={`Kolom di ${DAFTAR_SUMBER[kedua.sumber].label}`}
                          onPilih={v => setKedua(k => (k && k.cocok.jenis === 'kolom' ? { ...k, cocok: { ...k.cocok, kunci2: v } } : k))} />
                      </div>
                    </>
                  )}
                </div>
                <div className="lk-taut-cek">Baris Tujuan
                  <span>
                    <label className="lk-taut-inline" data-tooltip="Baris Tujuan biasanya milik Dinas, sedangkan RS berhenti di Sasaran. Centang bila anggaran & realisasi boleh tampil di baris Tujuan." data-tooltip-pos="below">
                      <input type="checkbox" checked={tampilkanAngkaTujuan} onChange={e => setTampilkanAngkaTujuan(e.target.checked)} />
                      Tampilkan anggaran &amp; realisasi di baris Tujuan
                    </label>
                  </span>
                </div>
                <p className="lk-hint lk-taut-ket">
                  Baris dicocokkan tanpa beda huruf besar/kecil &amp; spasi ganda; yang tidak ketemu ditulis “—”.
                  Sumber kedua tidak menambah atau membuang baris. Sesudah mengubah ini, tekan <b>Tarik Ulang</b> di bawah.
                  {' '}Kolomnya muncul di pilihan “Isi dari…” tiap kolom.
                </p>
              </>
            )}
              </>
            )}
          </section>

          <section id="lk-taut-sec-kolom" className="lk-taut-sec">
            {judulLipat('kolom', `2. Kolom tabel (${kolom.length}/${BATAS_KOLOM})`)}
            {!dilipat.kolom && (
              <>
                <KisiKepala kepala={kepala} letak={letak} lebar={kolom.map(k => k.lebar ?? LEBAR_BAWAAN)}
                  onUbah={(kp, lt) => setBentuk(b => ({ ...b, kepala: kp, letak: lt }))} />
                <div className="lk-taut-kolom">
              {kolom.map((k, i) => {
                const isi = k.taut?.isi;
                const ks = isi?.jenis === 'sumber' ? perKunci.get(isi.kunci)
                  : isi?.jenis === 'sumber2' ? katalog2.find(d => d.kunci === isi.kunci) : undefined;
                const galatRumus = isi?.jenis === 'rumus' ? periksaRumusKolom(isi.ekspresi, kolom.length, i) : null;
                const formatEfektif: FormatKolom = k.taut?.format ?? (ks ? formatBawaan(ks.jenis) : 'angka');
                return (
                  <div key={i} className={`lk-taut-baris${k.taut ? '' : ' kurang'}`}>
                    <span className="lk-taut-huruf">{colLabel(i)}</span>
                    <input className="lk-taut-nama" value={judulKolom(bentuk, i)} aria-label={`Judul kolom ${colLabel(i)}`}
                      disabled={letak[i] == null}
                      placeholder={letak[i] == null ? `digabung dengan ${kolomSegabung(kepala, i).map(colLabel).join(', ')} — ubah di kisi` : 'Judul kolom'}
                      onChange={e => { const v = e.target.value; setBentuk(b => denganJudul(b, i, v)); }} />
                    <PilihCari nilai={nilaiIsi(k.taut)} opsi={opsiIsi()} ariaLabel={`Isi kolom ${colLabel(i)}`}
                      onPilih={v => pilihIsi(i, v)} />
                    {isi?.jenis === 'sumber' && (
                      <>
                        {(isi.kunciLain ?? []).map((kk, j) => (
                          <select key={`lain-${j}`} className="lk-taut-isi" value={kk}
                            aria-label={`Kolom sumber lain ${j + 1} untuk kolom ${colLabel(i)}`}
                            onChange={e => ubahKunciLain(i, j, e.target.value)}>
                            <option value="">— buang —</option>
                            {grupKatalog.map(([grup, daftar]) => (
                              <optgroup key={grup} label={grup}>
                                {daftar.map(d => (
                                  <option key={d.kunci} value={d.kunci}
                                    disabled={d.kunci === isi.kunci || (isi.kunciLain ?? []).some((x, xj) => xj !== j && x === d.kunci)}>
                                    {d.label}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        ))}
                        {1 + (isi.kunciLain ?? []).length < BATAS_GABUNG_KOLOM && (
                          <button type="button" className="lk-taut-tambah" onClick={() => tambahKunciLain(i)}
                            data-tooltip="Isi kolom ini dari beberapa kolom sumber — yang dipakai nilai pertama yang terisi (mis. Program lalu Kegiatan, jadi satu kolom memuat keduanya)" data-tooltip-pos="below">
                            <Plus size={12} /> Gabung kolom
                          </button>
                        )}
                      </>
                    )}
                    {isi?.jenis === 'rumus' && (
                      <input className="lk-taut-rumus" value={isi.ekspresi} placeholder="mis. =C-D atau =D/C" aria-label={`Rumus kolom ${colLabel(i)}`}
                        onChange={e => ubahTaut(i, { isi: { jenis: 'rumus', ekspresi: e.target.value } })} />
                    )}
                    {isi?.jenis === 'tangan' && (
                      <span className="lk-taut-ket">
                        Diketik langsung di tabel; isiannya ikut barisnya saat Perbarui
                        {jumlahIsianTangan(k.taut) > 0 ? ` · ${jumlahIsianTangan(k.taut)} terisi` : ''}.
                      </span>
                    )}
                    {isi && isi.jenis !== 'nomor' && isi.jenis !== 'nomorTingkat' && isi.jenis !== 'tangan' && (
                      <>
                        <select value={formatEfektif} aria-label="Format angka" onChange={e => ubahTaut(i, { format: e.target.value as FormatKolom })}>
                          <option value="teks">Teks</option><option value="angka">Angka</option>
                          <option value="rp">Rupiah (Rp)</option><option value="persen">Persen</option>
                        </select>
                        <select value={k.taut?.desimal ?? ''} aria-label="Desimal" disabled={formatEfektif === 'teks'}
                          onChange={e => ubahTaut(i, { desimal: e.target.value === '' ? undefined : Number(e.target.value) })}>
                          <option value="">Desimal otomatis</option>
                          {[0, 1, 2, 3].map(d => <option key={d} value={d}>{d} desimal</option>)}
                        </select>
                      </>
                    )}
                    {isi && isi.jenis !== 'tangan' && isi.jenis !== 'nomor' && isi.jenis !== 'nomorTingkat' && (
                      <label className="lk-taut-inline" data-tooltip="Baris berurutan yang isinya sama digabung jadi satu sel (mis. Sasaran yang punya beberapa indikator)" data-tooltip-pos="below">
                        <input type="checkbox" checked={!!k.taut?.gabungSama} onChange={e => ubahTaut(i, { gabungSama: e.target.checked })} />Gabung sama
                      </label>
                    )}
                    {isi?.jenis === 'sumber' && adaTingkat && (
                      <label className="lk-taut-inline" data-tooltip="Uraian menjorok sesuai tingkatnya (program, kegiatan, …)" data-tooltip-pos="below">
                        <input type="checkbox" checked={!!k.taut?.bertingkat} onChange={e => ubahTaut(i, { bertingkat: e.target.checked })} />Bertingkat
                      </label>
                    )}
                    <span className="lk-taut-ctl">
                      <button aria-label="Geser kiri" data-tooltip="Geser ke kiri" data-tooltip-pos="below" disabled={i === 0} onClick={() => geser(i, -1)}><ChevronLeft size={13} /></button>
                      <button aria-label="Geser kanan" data-tooltip="Geser ke kanan" data-tooltip-pos="below" disabled={i === kolom.length - 1} onClick={() => geser(i, 1)}><ChevronRight size={13} /></button>
                      <button aria-label="Hapus kolom" data-tooltip="Hapus kolom" data-tooltip-pos="below" disabled={kolom.length <= 1} onClick={() => hapusKolom(i)}>×</button>
                    </span>
                    {galatRumus && 'galat' in galatRumus && <div className="lk-taut-galat kecil">{galatRumus.galat}</div>}
                  </div>
                );
              })}
            </div>
            <div className="lk-taut-aksi">
                <button className="lk-taut-tambah" onClick={tambahKolom} disabled={kolom.length >= BATAS_KOLOM}><Plus size={13} /> Kolom</button>
                <button className="lk-taut-tambah" type="button" onClick={() => void simpanTemplatIni()} disabled={!lengkap || memuat || templatSibuk}
                  data-tooltip="Simpan sumber, setelan, dan kolom tabel ini sebagai templat di server" data-tooltip-pos="below">
                  <Sparkles size={12} /> Simpan sebagai templat
                </button>
                {payload.tautan && (
                  <button className="lk-taut-tambah" type="button" onClick={() => void kembalikanTautan()} disabled={!adaPerubahan || memuat}
                    data-tooltip="Buang perubahan yang belum dimasukkan dan kembali ke sumber, setelan, serta kolom tautan tersimpan" data-tooltip-pos="below">
                    Kembalikan ke tautan tersimpan
                  </button>
                )}
                {adaTebal && (
                  <label className="lk-taut-inline"><input type="checkbox" checked={tebalInduk} onChange={e => setTebalInduk(e.target.checked)} />Tebalkan baris induk (total &amp; program)</label>
                )}
              </div>
              </>
            )}
          </section>

          {hasil && (
            <section id="lk-taut-sec-baris" className="lk-taut-sec">
              {judulLipat('baris', `3. Baris yang tampil (${hasil.baris.length - hasil.baris.filter(b => sembunyiSet.has(b.kunci)).length}/${hasil.baris.length})`)}
              {!dilipat.baris && (
                <>
                  <div className="lk-taut-aksi">
                    <button className="lk-taut-tambah" onClick={() => setSembunyi([])} disabled={sembunyi.length === 0}>Tampilkan semua</button>
                  </div>
                  <div className="lk-taut-daftar">
                    {hasil.baris.map(b => (
                      <label key={b.kunci} className="lk-taut-inline baris" style={{ paddingLeft: 6 + (b.indent ?? 0) * 14 }}>
                        <input type="checkbox" checked={!sembunyiSet.has(b.kunci)}
                          onChange={e => setSembunyi(s => (e.target.checked ? s.filter(x => x !== b.kunci) : [...s, b.kunci]))} />
                        <span className={b.tebal ? 'tebal' : undefined}>{b.label || '(tanpa uraian)'}</span>
                      </label>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}
        </div>

        <div className="lk-taut-kaki">
          <div className="lk-taut-aksi">
            <PrimaButton variant="purple" size="sm" iconLeft={<RefreshCw size={14} />} onClick={() => void tarik()}
              disabled={memuat || tahunSalah} data-tooltip={tahunSalah ? PESAN_TAHUN_RENAKSI(Number(setelan.tahun)) : undefined}>
              {memuat ? 'Menarik…' : hasil ? 'Tarik Ulang' : 'Tarik Data'}
            </PrimaButton>
            {hasil && !basi && <span className="lk-taut-ok">{hasil.baris.length} baris · {hasil.ringkas}</span>}
            {basi && <span className="lk-taut-peringatan">Setelan berubah sejak ditarik.</span>}
            {tahunSalah && <span className="lk-taut-peringatan">{PESAN_TAHUN_RENAKSI(Number(setelan.tahun))}</span>}
          </div>
          {galat && <div className="lk-taut-galat">{galat}</div>}
          {hasil && hasil.catatan.length > 0 && (
            <ul className="lk-taut-catatan">{hasil.catatan.map((c, i) => <li key={i}>{c}</li>)}</ul>
          )}
        </div>
        {masalah.length > 0 && <ul className="lk-taut-masalah">{masalah.map((m, i) => <li key={i}>{m}</li>)}</ul>}
        <div className="lk-modal-actions">
          <PrimaButton variant="ghost" onClick={() => void tutup()} disabled={memuat}>Batal</PrimaButton>
          <PrimaButton menulis variant="primary" onClick={masukkan} disabled={memuat || masalah.length > 0}>Masukkan ke Tabel</PrimaButton>
        </div>
      </div>
    </div>
  );
}

function Pratinjau({ kolom, align, headerRows, rows }: { kolom: string[]; align: TabelAlign[]; headerRows: number; rows: TabelCell[][] }) {
  const tampil = rows.slice(0, headerRows + BARIS_PRATINJAU);
  const meta = buildTableMeta(tampil, kolom.length);
  return (
    <div className="lk-taut-pratinjau">
      <table>
        {headerRows === 0 && (
          <thead><tr>{kolom.map((k, i) => <th key={i}>{k}</th>)}</tr></thead>
        )}
        <tbody>
          {tampil.map((r, ri) => (
            <tr key={ri} className={ri < headerRows ? 'kepala' : undefined}>
              {r.map((c, ci) => {
                const m = meta[ri][ci];
                if (m.kind === 'skip' || m.kind === 'vcont') return null;
                return (
                  <td key={ci} colSpan={m.cs} rowSpan={m.kind === 'origin' ? Math.min(m.rs, tampil.length - ri) : 1}
                    style={{ textAlign: ri < headerRows ? 'center' : (c.al ?? align[ci] ?? 'left'), fontWeight: c.b || ri < headerRows ? 700 : undefined, whiteSpace: 'pre' }}>
                    {displayValue(tampil, ri, ci)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > tampil.length && <div className="lk-hint">… {rows.length - tampil.length} baris lagi.</div>}
    </div>
  );
}
