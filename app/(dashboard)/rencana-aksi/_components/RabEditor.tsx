'use client';
// app/(dashboard)/rencana-aksi/_components/RabEditor.tsx — editor satu dokumen RAB sub kegiatan.
// Konsep: docs/konsep/renaksi/CONCEPT-renaksi-rab.md §10.3. Yang menulis ke server SATU tombol Simpan (L78);
// "belum tersimpan" dihitung dari isi layar terhadap isi tersimpan (L79b), bukan bendera yang disetel tangan.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ArrowDown, ArrowUp, Calculator, ChevronLeft, ChevronRight, Copy, Download, FileUp, FolderPlus, Lock, Plus, Save, X } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import DeleteButton from '@/components/ui/DeleteButton';
import SoftSelect from '@/components/ui/SoftSelect';
import { confirmDialog, pilihDialog, promptDialog } from '@/components/ui/ConfirmDialog';
import { KunciMenu } from '@/components/ui/KunciTulis';
import BukaDiDrive from '@/components/drive/BukaDiDrive';
import { useIngatkanBelumTersimpan, bolehTinggalkanHalaman } from '@/lib/shared/belum-tersimpan';
import { bacaDesimal, bersihkanKetikan, tulisDesimal } from '@/lib/shared/desimal';
import { kunciSumber, labelSumber, paguSubKegiatan, type Pagu } from '@/lib/renaksi/pagu';
import {
  BATAS_BARIS_RAB, BATAS_FAKTOR, BATAS_TINGKAT_RAB, alasanTolakRab, bacaRupiah, bakukanKop, bandingPaguDokumen, barisBaru,
  jumlahRincian, kelompokkanRab, kunciSubRab, lipatRab, peringatanRab, rapikanTingkat, sidikRab, totalRab, tulisKoefisien, tulisRupiah, uidBaris, volumeBaris,
  type BarisRab, type FaktorKoefisien, type KopRab, type TampilanRab,
} from '@/lib/renaksi/rab';
import { gabungRab, kalimatGabung, type BentrokRab, type HasilGabungRab, type IsiRab, type PihakRab } from '@/lib/renaksi/rab-gabung';
import { barisDariTempel } from '@/lib/renaksi/rab-impor';
import { cariSaranUraian, hargaBerbeda, kunciKodeRekening, petaAcuan, type AcuanHarga } from '@/lib/renaksi/rab-saran';
import type { DokumenRab } from '@/lib/data/renaksi-rab';
import { RabApiError, apiList, apiRabAcuan, apiRabBaca, apiRabBuat, apiRabBuka, apiRabFinal, apiRabHapus, apiRabKodeAsing, apiRabSaranRekening, apiRabSimpan } from '../_lib/api';
import RabImporModal from './RabImporModal';
import RabSalinModal from './RabSalinModal';
import RabUnduhModal from './RabUnduhModal';

type Notify = (pesan: string, jenis?: 'success' | 'info' | 'warning' | 'error') => void;
type BarisForm = BarisRab & { kid: number };

const MONO = { fontFamily: '"JetBrains Mono", ui-monospace, monospace' } as const;
const SEL = 'w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[12.5px] text-slate-800 outline-none focus:border-[#EF9F27] disabled:opacity-60';
const lepasKid = (b: BarisForm): BarisRab => ({
  uid: b.uid, tipe: b.tipe, tingkat: b.tingkat, uraian: b.uraian, rekening_kode: b.rekening_kode, rekening_nama: b.rekening_nama, koefisien: b.koefisien,
  volume: b.volume, satuan: b.satuan, harga_satuan: b.harga_satuan, keterangan: b.keterangan,
});
// Kunci React baris form — penghitung modul, bukan ref: `aksi` dioper ke baris saat render.
let kidTerakhir = 0;
const kidBaru = () => ++kidTerakhir;
const adaIsi = (b: BarisRab) => !!b.uraian.trim() || b.volume != null || b.harga_satuan != null || !!b.koefisien?.length;

interface Aksi {
  ubah: (kid: number, tambal: Partial<BarisRab>) => void;
  hapus: (kid: number) => void;
  geser: (kid: number, arah: -1 | 1) => void;
  tingkat: (kid: number, arah: -1 | 1) => void;
  sisip: (sesudahKid: number | null, tipe: BarisRab['tipe']) => void;
  /** Banyak sel dari Excel ditempel di baris ini: disisipkan sesudahnya (baris kosong digantikan). */
  tempel: (kid: number, teks: string) => void;
  bukaKoefisien: (kid: number | null) => void;
}

/** Isian angka: teks sendiri selama difokus (supaya "7," tidak langsung jadi 7), angka baku di luar itu. */
function SelAngka({ nilai, rupiah, onUbah, mati, label, hanyaBaca }: {
  nilai: number | null; rupiah?: boolean; onUbah: (n: number | null) => void; mati: boolean; label: string; hanyaBaca?: boolean;
}) {
  const tulis = (n: number | null) => (rupiah ? tulisRupiah(n) : tulisDesimal(n, 2));
  const [teks, setTeks] = useState<string | null>(null);
  return (
    <input
      type="text" inputMode={rupiah ? 'numeric' : 'decimal'} aria-label={label}
      className={`${SEL} text-right tabular-nums`} style={MONO}
      value={teks ?? tulis(nilai)} disabled={mati} readOnly={hanyaBaca}
      onFocus={() => { if (!hanyaBaca) setTeks(tulis(nilai)); }}
      onChange={e => {
        const t = bersihkanKetikan(e.target.value);
        setTeks(t);
        onUbah(rupiah ? bacaRupiah(t) : bacaDesimal(t));
      }}
      onBlur={() => setTeks(null)}
    />
  );
}

/** Kode rekening dengan saran dari Master Akun. Boleh diketik sendiri — sarannya tidak mengikat. */
function IsianRekening({ kode, nama, mati, asing, onUbah }: {
  kode: string | null; nama: string | null; mati: boolean;
  /** Kodenya tidak ada di Master Akun — ditandai, tidak ditolak. */
  asing: boolean;
  onUbah: (kode: string | null, nama: string | null) => void;
}) {
  const [saran, setSaran] = useState<{ kode: string; uraian: string }[]>([]);
  const [letak, setLetak] = useState<{ kiri: number; atas: number; lebar: number } | null>(null);
  const kotak = useRef<HTMLDivElement | null>(null);
  const giliran = useRef(0);

  const cari = (teks: string, el: HTMLInputElement) => {
    const nomor = ++giliran.current;
    if (teks.trim().length < 2) { setSaran([]); setLetak(null); return; }
    const r = (kotak.current ?? el).getBoundingClientRect();
    window.setTimeout(() => {
      if (nomor !== giliran.current) return;
      void (async () => {
        try {
          const hasil = await apiRabSaranRekening(teks.trim());
          if (nomor !== giliran.current) return;
          setSaran(hasil);
          setLetak(hasil.length ? { kiri: r.left, atas: r.bottom + 2, lebar: Math.max(r.width, 320) } : null);
        } catch { /* saran hanya bantuan; tanpa saran isian tetap bisa diketik */ }
      })();
    }, 250);
  };
  const tutup = () => { giliran.current++; setLetak(null); };
  const wadah = typeof document === 'undefined' ? null : document.querySelector('.ra-scope');

  return (
    <div ref={kotak} className="mt-1 flex flex-wrap gap-1.5">
      <input
        type="text" aria-label="Kode rekening" placeholder="Kode rekening" maxLength={64}
        className={`${SEL} w-44 shrink-0 ${asing ? 'border-[#BA7517]' : ''}`} style={MONO} value={kode ?? ''} disabled={mati}
        onChange={e => { onUbah(e.target.value || null, nama); cari(e.target.value, e.target); }}
        onBlur={() => window.setTimeout(tutup, 150)}
      />
      <input
        type="text" aria-label="Nama rekening" placeholder="Nama rekening" maxLength={255}
        className={`${SEL} min-w-0 flex-1`} value={nama ?? ''} disabled={mati}
        onChange={e => { onUbah(kode, e.target.value || null); cari(e.target.value, e.target); }}
        onBlur={() => window.setTimeout(tutup, 150)}
      />
      {letak && wadah && createPortal(
        <div
          className="fixed z-[70] max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl"
          style={{ left: Math.min(letak.kiri, window.innerWidth - letak.lebar - 8), top: letak.atas, width: letak.lebar }}
        >
          {saran.map(s => (
            <button
              key={`${s.kode}|${s.uraian}`} type="button"
              className="flex w-full cursor-pointer items-baseline gap-2 px-2.5 py-1.5 text-left text-[12px] text-slate-700 hover:bg-[#EF9F27]/10"
              onMouseDown={e => { e.preventDefault(); onUbah(s.kode, s.uraian); tutup(); }}
            >
              <span className="shrink-0 text-slate-500" style={MONO}>{s.kode}</span>
              <span className="truncate">{s.uraian}</span>
            </button>
          ))}
          <div className="px-2.5 pt-1 text-[11px] text-slate-400">Dari Master Akun. Boleh diketik sendiri.</div>
        </div>, wadah)}
      {asing && <div className="w-full text-[11px] text-[#BA7517]">Kode ini tidak ada di Master Akun. Tetap bisa disimpan.</div>}
    </div>
  );
}

/** Uraian rincian dengan saran dari RAB lain (dicari di peramban dari acuan yang sudah dimuat) + tempel banyak sel. */
function IsianUraian({ kid, nilai, mati, acuan, onUbah, onPilih, onKeyDown, onTempel }: {
  kid: number; nilai: string; mati: boolean; acuan: readonly AcuanHarga[];
  onUbah: (uraian: string) => void; onPilih: (a: AcuanHarga) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void; onTempel: (e: React.ClipboardEvent<HTMLInputElement>) => void;
}) {
  const [letak, setLetak] = useState<{ kiri: number; atas: number; lebar: number } | null>(null);
  const saran = letak ? cariSaranUraian(acuan, nilai) : [];
  const buka = (el: HTMLInputElement) => { const r = el.getBoundingClientRect(); setLetak({ kiri: r.left, atas: r.bottom + 2, lebar: Math.max(r.width, 340) }); };
  const wadah = typeof document === 'undefined' ? null : document.querySelector('.ra-scope');
  return (
    <>
      <input type="text" data-rab-uraian={kid} aria-label="Uraian rincian" placeholder="Uraian belanja" maxLength={500}
        className={SEL} value={nilai} disabled={mati} autoComplete="off"
        onChange={e => { onUbah(e.target.value); buka(e.target); }}
        onBlur={() => window.setTimeout(() => setLetak(null), 150)}
        onKeyDown={e => { if (e.key === 'Escape') setLetak(null); onKeyDown(e); }} onPaste={onTempel} />
      {letak && saran.length > 0 && wadah && createPortal(
        <div className="fixed z-[70] max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl"
          style={{ left: Math.min(letak.kiri, window.innerWidth - letak.lebar - 8), top: letak.atas, width: letak.lebar }}>
          {saran.map(a => (
            <button key={a.uraian} type="button"
              className="flex w-full cursor-pointer items-baseline gap-2 px-2.5 py-1.5 text-left text-[12px] text-slate-700 hover:bg-[#EF9F27]/10"
              onMouseDown={e => { e.preventDefault(); onPilih(a); setLetak(null); }}>
              <span className="min-w-0 flex-1 truncate">{a.uraian}</span>
              <span className="shrink-0 text-slate-500">{a.satuan ?? ''}</span>
              <span className="shrink-0 tabular-nums text-slate-700" style={MONO}>{tulisRupiah(a.harga)}</span>
              <span className="shrink-0 text-[11px] text-slate-400">{a.tahun}</span>
            </button>
          ))}
          <div className="px-2.5 pt-1 text-[11px] text-slate-400">Dari RAB lain yang sudah tersimpan. Memilih mengisi uraian, satuan, dan harga.</div>
        </div>, wadah)}
    </>
  );
}

function IsianKoefisien({ koefisien, mati, onUbah, onTutup }: {
  koefisien: FaktorKoefisien[] | null; mati: boolean; onUbah: (k: FaktorKoefisien[] | null) => void; onTutup: () => void;
}) {
  const isi = koefisien?.length ? koefisien : [{ n: 0, s: '' }];
  const setel = (i: number, tambal: Partial<FaktorKoefisien>) => onUbah(isi.map((f, j) => (j === i ? { ...f, ...tambal } : f)));
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
      <span className="text-[11.5px] font-semibold text-slate-500">Koefisien</span>
      {isi.map((f, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <span className="text-slate-400">×</span>}
          <span className="w-20"><SelAngka nilai={f.n || null} onUbah={n => setel(i, { n: n ?? 0 })} mati={mati} label={`Angka faktor ${i + 1}`} /></span>
          <input
            type="text" aria-label={`Satuan faktor ${i + 1}`} placeholder="satuan" maxLength={30}
            className={`${SEL} w-20`} value={f.s} disabled={mati} onChange={e => setel(i, { s: e.target.value })}
          />
        </span>
      ))}
      {!mati && isi.length < BATAS_FAKTOR && (
        <button type="button" className="cursor-pointer rounded-md px-1.5 py-1 text-[11.5px] font-semibold text-[#EF9F27] hover:bg-[#EF9F27]/10"
          onClick={() => onUbah([...isi, { n: 0, s: '' }])}>+ faktor</button>
      )}
      {!mati && koefisien?.length ? (
        <button type="button" className="cursor-pointer rounded-md px-1.5 py-1 text-[11.5px] font-semibold text-slate-500 hover:bg-[#EF9F27]/10"
          onClick={() => { onUbah(null); onTutup(); }}>Lepas koefisien</button>
      ) : null}
      <button type="button" aria-label="Tutup koefisien" className="ml-auto cursor-pointer rounded-md p-1 text-slate-400 hover:bg-[#EF9F27]/10" onClick={onTutup}>
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

interface PropsBaris {
  b: BarisForm; nomor: string; totalKelompok: number; ingat: string; mati: boolean;
  /** Kedalaman tampil: kelompok = tingkatnya; rincian = tingkat kelompok pemiliknya + 1. */
  dalam: number; bisaMasuk: boolean;
  /** Tampilan ringkas: isi rincian tetap bisa diubah, tetapi susunan (pindah, tingkat, hapus, sisip) hanya di Lengkap. */
  ringkas: boolean;
  tampilRekening: boolean; koefisienTerbuka: boolean; pertama: boolean; terakhir: boolean; aksi: Aksi;
  /** Acuan uraian · satuan · harga dari RAB lain (larik yang sama untuk semua baris — identitasnya tetap). */
  acuan: readonly AcuanHarga[];
  /** Harga baris ini berbeda dari harga terakhir uraian yang sama; null = sama / tak ada pembanding. */
  hargaLain: AcuanHarga | null;
  rekeningAsing: boolean;
}

const TOMBOL_KECIL = 'cursor-pointer rounded-md p-1 text-slate-400 hover:bg-[#EF9F27]/10 disabled:cursor-default disabled:opacity-30';

const BarisTabel = memo(function BarisTabel({ b, nomor, totalKelompok, ingat, mati, dalam, bisaMasuk, ringkas, tampilRekening, koefisienTerbuka, pertama, terakhir, aksi, acuan, hargaLain, rekeningAsing }: PropsBaris) {
  const tombolBaris = !mati && !ringkas && (
    <div className="flex items-center justify-end gap-0.5">
      {b.tipe === 'KELOMPOK' && (
        <>
          <button type="button" aria-label="Naikkan tingkat kelompok" data-tooltip="Keluarkan satu tingkat" disabled={b.tingkat <= 1}
            onClick={() => aksi.tingkat(b.kid, -1)} className={TOMBOL_KECIL}><ChevronLeft className="h-3.5 w-3.5" /></button>
          <button type="button" aria-label="Turunkan tingkat kelompok" data-tooltip="Jadikan anak kelompok di atasnya" disabled={!bisaMasuk}
            onClick={() => aksi.tingkat(b.kid, 1)} className={TOMBOL_KECIL}><ChevronRight className="h-3.5 w-3.5" /></button>
        </>
      )}
      <button type="button" aria-label="Naikkan baris" disabled={pertama} onClick={() => aksi.geser(b.kid, -1)} className={TOMBOL_KECIL}><ArrowUp className="h-3.5 w-3.5" /></button>
      <button type="button" aria-label="Turunkan baris" disabled={terakhir} onClick={() => aksi.geser(b.kid, 1)} className={TOMBOL_KECIL}><ArrowDown className="h-3.5 w-3.5" /></button>
      <DeleteButton aria-label="Hapus baris" onClick={() => aksi.hapus(b.kid)} />
    </div>
  );
  const tekan = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (mati || ringkas) return;
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const el = e.currentTarget;
      aksi.geser(b.kid, e.key === 'ArrowUp' ? -1 : 1);
      window.setTimeout(() => el.focus(), 0);
      return;
    }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    aksi.sisip(b.kid, e.ctrlKey || e.metaKey ? 'KELOMPOK' : 'RINCIAN');
  };
  // Satu sel = tempel biasa. Banyak sel (ada tab atau baris baru) = baris RAB; hanya di tampilan Lengkap.
  const tempel = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const teks = e.clipboardData.getData('text');
    if (mati || ringkas || !/[\t\n]/.test(teks.replace(/[\r\n]+$/, ''))) return;
    e.preventDefault();
    aksi.tempel(b.kid, teks);
  };
  const jorok = { paddingLeft: 8 + Math.max(0, dalam - 1) * 18 };

  if (b.tipe === 'KELOMPOK') {
    return (
      <tr className={`border-t border-slate-200 ${dalam === 1 ? 'bg-[#EF9F27]/10' : 'bg-[#EF9F27]/5'}`}>
        <td className="whitespace-nowrap px-2 py-1.5 text-center text-[12px] font-bold text-slate-700">{nomor}</td>
        <td className="py-1.5 pr-2" colSpan={4} style={jorok}>
          <input type="text" data-rab-uraian={b.kid} aria-label="Nama kelompok" placeholder="Nama kelompok, misalnya Media Promosi Kesehatan"
            maxLength={500} className={`${SEL} ${dalam === 1 ? 'font-bold' : 'font-semibold'}`} value={b.uraian} disabled={mati || ringkas}
            onChange={e => aksi.ubah(b.kid, { uraian: e.target.value })} onKeyDown={tekan} onPaste={tempel} />
          {ingat && <div className="mt-1 text-[11.5px] text-slate-500">{ingat}</div>}
        </td>
        <td className="px-2 py-1.5 text-right text-[12.5px] font-bold tabular-nums text-slate-800" style={MONO}>{tulisRupiah(totalKelompok)}</td>
        <td className="px-1 py-1.5">{tombolBaris}</td>
      </tr>
    );
  }

  const berkoefisien = !!b.koefisien?.length;
  const jumlah = jumlahRincian(b);
  return (
    <tr className="border-t border-slate-100 align-top">
      <td className="px-2 py-1.5" />
      <td className="py-1.5 pr-2" style={jorok}>
        <IsianUraian kid={b.kid} nilai={b.uraian} mati={mati} acuan={acuan} onKeyDown={tekan} onTempel={tempel}
          onUbah={uraian => aksi.ubah(b.kid, { uraian })}
          onPilih={a => aksi.ubah(b.kid, { uraian: a.uraian, satuan: a.satuan, harga_satuan: a.harga })} />
        {tampilRekening && (
          <IsianRekening kode={b.rekening_kode} nama={b.rekening_nama} mati={mati} asing={rekeningAsing}
            onUbah={(kode, nama) => aksi.ubah(b.kid, { rekening_kode: kode, rekening_nama: nama })} />
        )}
        {koefisienTerbuka && (
          <IsianKoefisien koefisien={b.koefisien} mati={mati}
            onUbah={k => aksi.ubah(b.kid, { koefisien: k })} onTutup={() => aksi.bukaKoefisien(null)} />
        )}
        {!koefisienTerbuka && berkoefisien && (
          <button type="button" className="mt-1 cursor-pointer text-left text-[11.5px] text-slate-500 hover:text-[#EF9F27]" onClick={() => aksi.bukaKoefisien(b.kid)}>
            {tulisKoefisien(b.koefisien)}
          </button>
        )}
        {ingat && <div className="mt-1 text-[11.5px] text-[#BA7517]">{ingat}</div>}
      </td>
      <td className="px-1 py-1.5">
        <div className="flex items-center gap-1">
          <SelAngka nilai={volumeBaris(b)} onUbah={n => aksi.ubah(b.kid, { volume: n })} mati={mati} hanyaBaca={berkoefisien} label="Volume" />
          {!mati && (
            <button type="button" aria-label="Hitung volume dari koefisien" data-tooltip="Hitung volume dari koefisien, misalnya 240 orang × 3 kali"
              onClick={() => aksi.bukaKoefisien(koefisienTerbuka ? null : b.kid)}
              className={`shrink-0 cursor-pointer rounded-md p-1 hover:bg-[#EF9F27]/10 ${berkoefisien ? 'text-[#EF9F27]' : 'text-slate-400'}`}>
              <Calculator className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </td>
      <td className="px-1 py-1.5">
        <input type="text" aria-label="Satuan" placeholder="satuan" maxLength={50} className={SEL} value={b.satuan ?? ''} disabled={mati}
          onChange={e => aksi.ubah(b.kid, { satuan: e.target.value || null })} onKeyDown={tekan} />
      </td>
      <td className="px-1 py-1.5">
        <SelAngka nilai={b.harga_satuan} rupiah onUbah={n => aksi.ubah(b.kid, { harga_satuan: n })} mati={mati} label="Harga satuan" />
        {hargaLain && (
          <div className="mt-0.5 text-right text-[10.5px] text-[#BA7517]" data-tooltip={`Uraian yang sama di RAB lain (${hargaLain.tahun}) memakai harga ini. Hanya pengingat.`}>
            terakhir {tulisRupiah(hargaLain.harga)}
          </div>
        )}
      </td>
      <td className="px-2 py-2.5 text-right text-[12.5px] tabular-nums text-slate-800" style={MONO}>{jumlah == null ? '—' : tulisRupiah(jumlah)}</td>
      <td className="px-1 py-1.5">{tombolBaris}</td>
    </tr>
  );
});

/** Yang diubah dua orang di tempat yang sama: dipilih satu per satu, tidak ada bawaan yang diam-diam menang. */
function ModalBentrok({ bentrok, oleh, olehSaya, onBatal, onTerapkan }: {
  bentrok: BentrokRab[]; oleh: string | null; olehSaya: boolean; onBatal: () => void; onTerapkan: (p: Record<string, PihakRab>) => void;
}) {
  const [pilihan, setPilihan] = useState<Record<string, PihakRab>>({});
  const semua = (p: PihakRab) => setPilihan(Object.fromEntries(bentrok.map(b => [b.kunci, p])));
  const lengkap = bentrok.every(b => pilihan[b.kunci]);
  const wadah = typeof document === 'undefined' ? null : document.querySelector('.ra-scope') ?? document.body;
  if (!wadah) return null;
  const tombol = (b: BentrokRab, p: PihakRab, judul: string, isi: string) => (
    <button type="button" onClick={() => setPilihan(v => ({ ...v, [b.kunci]: p }))} aria-pressed={pilihan[b.kunci] === p}
      className={`min-w-0 flex-1 cursor-pointer rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
        pilihan[b.kunci] === p ? 'border-[#EF9F27] bg-[#EF9F27]/15' : 'border-slate-200 hover:border-[#EF9F27]'}`}>
      <span className="block text-[10.5px] font-bold uppercase tracking-wide text-slate-500">{judul}</span>
      <span className="block break-words text-[12.5px] font-semibold text-slate-800">{isi}</span>
    </button>
  );
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#0f172a]/70" />
      <div className="relative flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl" role="dialog" aria-label="Pilih isi yang dipakai">
        <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[#EF9F27] to-[#BA7517]" />
        <div className="shrink-0 px-5 pt-4">
          <h3 className="text-base font-bold text-slate-800">{bentrok.length} tempat diubah {olehSaya ? 'di dua tempat' : 'dua orang'}</h3>
          <p className="mt-1 text-[12.5px] text-slate-500">
            {olehSaya ? 'Dokumen ini sudah Anda simpan dari tab atau perangkat lain sejak layar ini dibuka.' : `Dokumen ini sudah disimpan ${oleh ?? 'orang lain'} sejak Anda membukanya.`} Perubahan di tempat yang berbeda sudah digabung sendiri;
            untuk yang di bawah ini, pilih mana yang dipakai. Belum ada yang disimpan sampai Anda menekan Simpan.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <PrimaButton variant="ghost" size="sm" onClick={() => semua('saya')}>Semua punya saya</PrimaButton>
            <PrimaButton variant="ghost" size="sm" onClick={() => semua('mereka')}>Semua yang tersimpan</PrimaButton>
          </div>
        </div>
        <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto px-5 pb-1">
          {bentrok.map(b => (
            <div key={b.kunci} className="rounded-xl border border-slate-200 p-2.5">
              <div className="text-[12.5px] font-bold text-slate-800">{b.judul}</div>
              <div className="mb-1.5 text-[11.5px] text-slate-500">{b.label}</div>
              <div className="flex flex-wrap gap-2">
                {tombol(b, 'saya', 'Punya saya', b.saya)}
                {tombol(b, 'mereka', 'Yang tersimpan', b.mereka)}
              </div>
            </div>
          ))}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 px-5 py-3">
          <PrimaButton variant="ghost" size="sm" onClick={onBatal}>Batal</PrimaButton>
          <PrimaButton variant="primary" size="sm" disabled={!lengkap} onClick={() => onTerapkan(pilihan)}
            data-tooltip={lengkap ? undefined : 'Pilih dulu untuk tiap tempat'}>Pakai pilihan ini</PrimaButton>
        </div>
      </div>
    </div>,
    wadah,
  );
}

const kopDari = (d: DokumenRab): KopRab => ({ judul: d.judul, sumber: d.sumber, pagu: d.pagu, catatan: d.catatan });

/** Isi yang dibawa dari daftar saat dokumen dibuat (berkas atau dokumen lain) — masuk ke layar, belum tersimpan. */
export interface IsiAwalRab { baris: BarisRab[]; nama: string }

export default function RabEditor({ tahun, id, bolehUbah, izinFinal, bolehBukaFinal, namaSaya, paguRenaksi, isiAwal, baruDibuat, notify, onKembali, onGanti }: {
  tahun: number; id: number; bolehUbah: boolean;
  /** Dipasang SEKALI ke dokumen yang masih kosong; yang menulisnya tetap tombol Simpan (L78). */
  isiAwal?: IsiAwalRab | null;
  /** Dokumen ini dibuat di sesi ini: bila ditinggalkan sebelum pernah disimpan, ditanya apakah dokumen kosongnya dibuang. */
  baruDibuat?: boolean;
  /** Nama akun yang sedang masuk — supaya simpanan dari tab sendiri tidak disebut "orang lain". */
  namaSaya: string;
  /** Menu Finalisasi RAB: 'tutup' = tombolnya tidak digambar, 'lihat' = mati dengan sebab, 'ubah' = hidup. */
  izinFinal: 'tutup' | 'lihat' | 'ubah';
  /** Membuka kembali dokumen final: lantai Admin + izin Ubah Finalisasi (route sama). */
  bolehBukaFinal: boolean;
  /** Pagu Renaksi sub kegiatan dokumen ini pada jenisnya (murni/berlaku); null = belum berpagu. */
  paguRenaksi: Pagu | null;
  notify: Notify; onKembali: () => void;
  /** Dokumen ini sudah dihapus orang lain dan isinya dibuat lagi sebagai dokumen baru. */
  onGanti: (idBaru: number) => void;
}) {
  const [dokumen, setDokumen] = useState<DokumenRab | null>(null);
  const [gagal, setGagal] = useState('');
  const [kop, setKop] = useState<KopRab>({ judul: '', sumber: '', pagu: null, catatan: null });
  const [baris, setBaris] = useState<BarisForm[]>([]);
  const [dasar, setDasar] = useState('');
  // Isi saat dimuat/tersimpan terakhir — sisi "asal" penggabungan tiga sisi.
  const [asal, setAsal] = useState<IsiRab | null>(null);
  const [version, setVersion] = useState(0);
  const [menyimpan, setMenyimpan] = useState(false);
  // Penjaga kirim ganda: tombol yang dimatikan lewat state baru berlaku sesudah render berikutnya, sedangkan dua
  // tekanan beruntun bisa datang sebelum itu — keduanya terkirim, yang kedua pulang 409 atas simpanan sendiri.
  const sedangKirim = useRef(false);
  const [rekeningDibuka, setRekeningDibuka] = useState(false);
  const [koefisienKid, setKoefisienKid] = useState<number | null>(null);
  const [muatKe, setMuatKe] = useState(0);
  const [tanya, setTanya] = useState<{ terbaru: { dokumen: DokumenRab; baris: BarisRab[] }; saya: IsiRab; bentrok: BentrokRab[] } | null>(null);
  const [tampilan, setTampilan] = useState<TampilanRab>('lengkap');
  const [unduhBuka, setUnduhBuka] = useState(false);
  const [imporBuka, setImporBuka] = useState(false);
  const [salinBuka, setSalinBuka] = useState(false);
  const [pagu, setPagu] = useState<Pagu | null>(paguRenaksi);
  const [acuan, setAcuan] = useState<AcuanHarga[]>([]);
  const [kodeAsing, setKodeAsing] = useState<ReadonlySet<string>>(new Set());
  const kodeDicek = useRef(new Set<string>());
  const isiAwalDipakai = useRef(false);
  const kabar = useRef(notify);
  useEffect(() => { kabar.current = notify; }, [notify]);

  // Acuan saran & pembanding harga: sekali per dokumen. Gagal = editor tetap jalan tanpa saran.
  useEffect(() => {
    const ctrl = new AbortController();
    apiRabAcuan(tahun, id, ctrl.signal).then(a => { if (!ctrl.signal.aborted) setAcuan(a); }).catch(() => {});
    return () => ctrl.abort();
  }, [tahun, id]);

  useEffect(() => {
    const ctrl = new AbortController();
    void (async () => {
      try {
        const isi = await apiRabBaca(tahun, id, ctrl.signal);
        const k = kopDari(isi.dokumen);
        setDokumen(isi.dokumen); setKop(k); setBaris(isi.baris.map(b => ({ ...b, kid: kidBaru() }))); setVersion(isi.dokumen.version);
        setDasar(sidikRab(k, isi.baris)); setAsal({ kop: k, baris: isi.baris }); setGagal(''); setTanya(null);
        // Pembanding "belum tersimpan" tetap isi server yang kosong, jadi layar langsung bertanda belum tersimpan.
        if (isiAwal && !isiAwalDipakai.current && isi.dokumen.version === 0 && isi.baris.length === 0 && isi.dokumen.status === 'DRAFT') {
          isiAwalDipakai.current = true;
          setBaris(isiAwal.baris.map(b => ({ ...b, uid: uidBaris(), kid: kidBaru() })));
          kabar.current(`Isi "${isiAwal.nama}" sudah di layar. Periksa, lalu Simpan.`, 'info');
        }
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setGagal((e as Error).message || 'Dokumen RAB gagal dimuat.');
      }
    })();
    return () => ctrl.abort();
  }, [tahun, id, muatKe, isiAwal]);

  // Pagu Renaksi bisa berubah selagi dokumen terbuka (Data Entry di tab lain): dimuat ulang saat dokumen dibuka,
  // sesudah tiap simpan, dan saat tab ini kembali dilihat — paling sering sekali per 30 detik.
  const subProgram = dokumen?.program, subKegiatan = dokumen?.kegiatan, subNama = dokumen?.sub_kegiatan, jenisDokumen = dokumen?.jenis;
  useEffect(() => {
    if (subProgram == null || subNama == null) return;
    let batal = false, terakhir = 0;
    const kunci = kunciSubRab(subProgram, subKegiatan ?? '', subNama);
    const muat = async () => {
      if (Date.now() - terakhir < 30_000) return;
      terakhir = Date.now();
      try {
        const sub = await apiList(tahun, 'sub-kegiatan');
        if (batal) return;
        setPagu(paguSubKegiatan(sub, jenisDokumen === 'MURNI' ? 'murni' : 'berlaku').find(s => kunciSubRab(s.program, s.kegiatan, s.sub_kegiatan) === kunci)?.pagu ?? null);
      } catch { /* pembanding pagu hanya bantuan; yang lama tetap dipakai */ }
    };
    void muat();
    const lihat = () => { if (document.visibilityState === 'visible') void muat(); };
    document.addEventListener('visibilitychange', lihat);
    window.addEventListener('focus', lihat);
    return () => { batal = true; document.removeEventListener('visibilitychange', lihat); window.removeEventListener('focus', lihat); };
  }, [tahun, subProgram, subKegiatan, subNama, jenisDokumen, version]);

  const isi = useMemo(() => baris.map(lepasKid), [baris]);
  const kotor = dokumen !== null && sidikRab(kop, isi.filter(adaIsi)) !== dasar;
  useIngatkanBelumTersimpan(kotor ? 'Dokumen RAB ini punya perubahan yang belum disimpan.' : null);

  const final = dokumen?.status === 'FINAL';
  const mati = !bolehUbah || final || menyimpan;
  const kelompok = useMemo(() => kelompokkanRab(isi), [isi]);
  const total = useMemo(() => totalRab(isi), [isi]);
  const ingat = useMemo(() => {
    const peta = new Map<number, string>();
    for (const p of peringatanRab(isi)) if (!peta.has(p.indeks)) peta.set(p.indeks, p.pesan);
    return peta;
  }, [isi]);
  const banding = bandingPaguDokumen(total, kop.pagu);
  const tampilRekening = rekeningDibuka || isi.some(b => b.rekening_kode || b.rekening_nama);
  const petaHarga = useMemo(() => petaAcuan(acuan), [acuan]);

  // Kode rekening yang belum pernah ditanyakan dicek ke Master Akun, sesudah ketikan berhenti sebentar.
  const kodeUnik = useMemo(() => [...new Set(isi.map(b => (b.rekening_kode ?? '').trim()).filter(Boolean))].join('\u0000'), [isi]);
  useEffect(() => {
    const baru = kodeUnik.split('\u0000').filter(k => k && !kodeDicek.current.has(kunciKodeRekening(k)));
    if (!baru.length) return;
    const t = window.setTimeout(() => {
      void (async () => {
        try {
          const asing = await apiRabKodeAsing(baru);
          for (const k of baru) kodeDicek.current.add(kunciKodeRekening(k));
          if (asing.length) setKodeAsing(prev => new Set([...prev, ...asing.map(kunciKodeRekening)]));
        } catch { /* tanda ini hanya bantuan */ }
      })();
    }, 700);
    return () => window.clearTimeout(t);
  }, [kodeUnik]);

  const aksi = useMemo<Aksi>(() => ({
    ubah: (kid, tambal) => setBaris(prev => prev.map(b => (b.kid === kid ? { ...b, ...tambal } : b))),
    hapus: kid => setBaris(prev => prev.filter(b => b.kid !== kid)),
    geser: (kid, arah) => setBaris(prev => {
      const i = prev.findIndex(b => b.kid === kid);
      const j = i + arah;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const baru = [...prev];
      [baru[i], baru[j]] = [baru[j], baru[i]];
      return rapikanTingkat(baru) as BarisForm[];
    }),
    tingkat: (kid, arah) => setBaris(prev => rapikanTingkat(prev.map(b => (
      b.kid === kid && b.tipe === 'KELOMPOK' ? { ...b, tingkat: Math.min(Math.max(b.tingkat + arah, 1), BATAS_TINGKAT_RAB) } : b
    ))) as BarisForm[]),
    sisip: (sesudahKid, tipe) => {
      const kid = kidBaru();
      setBaris(prev => {
        if (prev.length >= BATAS_BARIS_RAB) return prev;
        const i = sesudahKid == null ? prev.length - 1 : prev.findIndex(b => b.kid === sesudahKid);
        // Kelompok baru sejajar dengan kelompok tempat kursor berada.
        let tingkat = 1;
        for (let j = i; j >= 0; j--) if (prev[j].tipe === 'KELOMPOK') { tingkat = prev[j].tingkat; break; }
        const baru = [...prev];
        baru.splice(i + 1, 0, { ...barisBaru(tipe, tipe === 'KELOMPOK' ? tingkat : 1), uid: uidBaris(), kid });
        return baru;
      });
      window.setTimeout(() => document.querySelector<HTMLInputElement>(`[data-rab-uraian="${kid}"]`)?.focus(), 30);
    },
    tempel: (kid, teks) => {
      const dibaca = barisDariTempel(teks).map(b => ({ ...b, uid: uidBaris(), kid: kidBaru() }));
      if (!dibaca.length) { kabar.current('Tempelan itu tidak memuat baris yang bisa dibaca.', 'warning'); return; }
      setBaris(prev => {
        const i = prev.findIndex(b => b.kid === kid);
        if (i < 0) return prev;
        const kosong = !adaIsi(prev[i]);
        const muat = Math.max(0, BATAS_BARIS_RAB - prev.length + (kosong ? 1 : 0));
        const hasil = [...prev];
        hasil.splice(kosong ? i : i + 1, kosong ? 1 : 0, ...dibaca.slice(0, muat));
        return rapikanTingkat(hasil) as BarisForm[];
      });
      kabar.current(`${dibaca.length} baris ditempel. Periksa, lalu Simpan.`, 'info');
    },
    bukaKoefisien: kid => setKoefisienKid(kid),
  }), []);

  // SATU pintu tulis isi dokumen (L78): Simpan, dan "Buat lagi" untuk dokumen yang sudah dihapus orang lain.
  const kirim = (idTujuan: number, versi: number, bersih: BarisRab[], force = false) =>
    apiRabSimpan({ id: idTujuan, tahun, expected_version: versi, ...kop, baris: bersih, ...(force ? { force: true } : {}) });

  function terapkanGabung(g: HasilGabungRab, terbaru: { dokumen: DokumenRab; baris: BarisRab[] }) {
    const km = kopDari(terbaru.dokumen);
    setDokumen(terbaru.dokumen); setKop(g.isi.kop); setBaris(g.isi.baris.map(b => ({ ...b, kid: kidBaru() })));
    // Angka kunci & pembanding "belum tersimpan" dari muatan TERBARU (L77): hasil gabungan memang belum tersimpan.
    setVersion(terbaru.dokumen.version); setDasar(sidikRab(km, terbaru.baris)); setAsal({ kop: km, baris: terbaru.baris }); setTanya(null);
    notify(kalimatGabung(g.ringkas, terbaru.dokumen.diubah_oleh, terbaru.dokumen.diubah_oleh === namaSaya), 'info');
  }

  /** Dokumennya sudah dihapus orang lain: ketikan tidak dibuang, ditawarkan jadi dokumen baru lewat jalur Buat yang ada. */
  async function tawarkanBuatLagi(bersih: BarisRab[]) {
    if (!dokumen) return;
    const lagi = await confirmDialog({
      title: 'Dokumen ini sudah dihapus orang lain',
      message: 'Isi di layar Anda masih utuh, tetapi dokumennya tidak ada lagi. Buat lagi sebagai dokumen baru di sub kegiatan yang sama, berisi yang ada di layar ini?',
      variant: 'warning', confirmLabel: 'Buat lagi', cancelLabel: 'Tetap di sini',
    });
    if (!lagi) return;
    try {
      const idBaru = await apiRabBuat({
        tahun, program: dokumen.program, kegiatan: dokumen.kegiatan, sub_kegiatan: dokumen.sub_kegiatan, jenis: dokumen.jenis,
        judul: kop.judul, sumber: kop.sumber, pagu: kop.pagu,
      });
      await kirim(idBaru, 0, bersih);
      notify('Dibuat lagi sebagai dokumen baru dan tersimpan.', 'success');
      onGanti(idBaru);
    } catch (e) {
      notify((e as Error).message || 'Dokumen baru gagal dibuat.', 'error');
    }
  }

  async function gabungDenganTerbaru(bersih: BarisRab[]) {
    let terbaru: { dokumen: DokumenRab; baris: BarisRab[] };
    try {
      terbaru = await apiRabBaca(tahun, id);
    } catch (e) {
      if (e instanceof RabApiError && e.kode === 'TIDAK_ADA') await tawarkanBuatLagi(bersih);
      else notify((e as Error).message || 'Versi terbaru gagal dimuat.', 'error');
      return;
    }
    if (terbaru.dokumen.status === 'FINAL') {
      notify(`Dokumen ini sudah difinalkan${terbaru.dokumen.final_oleh ? ` oleh ${terbaru.dokumen.final_oleh}` : ''}, jadi perubahan Anda tidak bisa disimpan.`, 'warning');
      setMuatKe(n => n + 1);
      return;
    }
    const mereka: IsiRab = { kop: kopDari(terbaru.dokumen), baris: terbaru.baris };
    const saya: IsiRab = { kop, baris: bersih };
    const g = gabungRab(asal ?? mereka, saya, mereka);
    if (g.bentrok.length) setTanya({ terbaru, saya, bentrok: g.bentrok });
    else terapkanGabung(g, terbaru);
  }

  async function simpan(force = false): Promise<void> {
    if (!dokumen || sedangKirim.current) return;
    const bersih = isi.filter(adaIsi);
    const tolak = alasanTolakRab(kop, bersih);
    if (tolak) { notify(tolak, 'error'); return; }
    sedangKirim.current = true;
    setMenyimpan(true);
    try {
      const h = await kirim(id, version, bersih, force);
      setVersion(h.version);
      setDasar(sidikRab(kop, bersih));
      setAsal({ kop, baris: bersih });
      setBaris(prev => prev.filter(adaIsi));
      notify(h.berubah ? `RAB tersimpan. Total Rp ${tulisRupiah(h.total)}.` : 'Tidak ada yang berubah, jadi tidak ada yang ditulis.', h.berubah ? 'success' : 'info');
    } catch (e) {
      const kode = e instanceof RabApiError ? e.kode : '';
      if (e instanceof RabApiError && kode === 'BARIS_BERKURANG') {
        const lanjut = await confirmDialog({
          title: 'Baris RAB akan berkurang banyak',
          message: `Tersimpan sekarang ${Number(e.data.existing ?? 0)} baris, yang akan ditulis ${Number(e.data.incoming ?? 0)} baris. `
            + 'Simpan mengganti seluruh isi dokumen, dan RAB belum punya riwayat untuk mengembalikannya. Kalau tabelnya tadi belum selesai termuat, batalkan lalu muat ulang.',
          variant: 'danger', confirmLabel: 'Ya, simpan apa adanya',
        });
        if (lanjut) { sedangKirim.current = false; setMenyimpan(false); await simpan(true); return; }
      } else if (kode === 'VERSION_CONFLICT') {
        await gabungDenganTerbaru(bersih);
      } else if (kode === 'TIDAK_ADA') {
        await tawarkanBuatLagi(bersih);
      } else if (kode === 'RAB_FINAL') {
        notify('Dokumen ini sudah difinalkan, jadi perubahan Anda tidak bisa disimpan.', 'warning');
        setMuatKe(n => n + 1);
      } else if (e instanceof RabApiError && e.status === 401) {
        notify('Sesi Anda sudah berakhir, jadi belum tersimpan. Masuk lagi di tab lain, lalu tekan Simpan di sini — isian di layar ini tidak hilang.', 'warning');
      } else {
        notify((e as Error).message || 'RAB gagal disimpan.', 'error');
      }
    } finally {
      sedangKirim.current = false;
      setMenyimpan(false);
    }
  }

  async function finalkan() {
    if (!dokumen || kotor || menyimpan || sedangKirim.current) return;
    const soalPagu = banding.keadaan === 'tanpa-pagu' ? 'Dokumen ini tidak punya pagu dokumen.'
      : banding.keadaan === 'pas' ? 'Totalnya pas dengan pagu dokumen.'
      : banding.keadaan === 'kurang' ? `Masih ada sisa Rp ${tulisRupiah(banding.selisih)} dari pagu dokumen Rp ${tulisRupiah(kop.pagu)}.`
      : `Totalnya melebihi pagu dokumen Rp ${tulisRupiah(-banding.selisih)}.`;
    const yakin = await confirmDialog({
      title: 'Finalkan dokumen RAB ini?',
      message: `Total RAB Rp ${tulisRupiah(total) || '0'}. ${soalPagu} Sesudah final, isinya tidak bisa diubah atau dihapus; membukanya kembali hanya bisa dilakukan Admin.`,
      variant: 'success', confirmLabel: 'Finalkan',
    });
    if (!yakin) return;
    setMenyimpan(true);
    try {
      await apiRabFinal(tahun, id, version);
      notify('Dokumen RAB difinalkan.', 'success');
    } catch (e) {
      const basi = e instanceof RabApiError && e.kode === 'VERSION_CONFLICT';
      notify(basi ? 'Dokumen ini sudah berubah sejak Anda membukanya, jadi belum difinalkan. Isi terbarunya dimuat; periksa lalu finalkan lagi.' : (e as Error).message || 'Gagal memfinalkan.', basi ? 'warning' : 'error');
    } finally {
      setMenyimpan(false);
      setMuatKe(n => n + 1);
    }
  }

  async function bukaKembali() {
    if (!dokumen || menyimpan || sedangKirim.current) return;
    const alasan = await promptDialog({
      title: 'Buka kembali dokumen final ini?',
      message: 'Dokumen kembali menjadi draf dan bisa diubah lagi. Pembukaan ini tercatat di jejak audit beserta alasannya.',
      label: 'Alasan membuka kembali', placeholder: 'Misalnya: harga satuan snack salah ketik', minLength: 10, maxLength: 300,
      variant: 'warning', confirmLabel: 'Buka kembali',
    });
    if (!alasan) return;
    setMenyimpan(true);
    try {
      await apiRabBuka(tahun, id, version, alasan);
      notify('Dokumen dibuka kembali sebagai draf.', 'success');
    } catch (e) {
      notify((e as Error).message || 'Gagal membuka kembali.', 'error');
    } finally {
      setMenyimpan(false);
      setMuatKe(n => n + 1);
    }
  }

  const kembali = async () => {
    // Dokumen yang dibuat di sesi ini dan belum pernah disimpan masih kosong di daftar (isi awal baru ada di layar).
    if (baruDibuat && dokumen && version === 0 && bolehUbah && !final && !sedangKirim.current) {
      const pilihan = await pilihDialog({
        title: 'Dokumen ini belum pernah disimpan',
        message: kotor
          ? 'Isi di layar belum disimpan, jadi dokumennya di daftar masih kosong. Kalau keluar sekarang, isi di layar ini hilang.'
          : 'Dokumen yang baru dibuat ini masih kosong.',
        confirmLabel: 'Keluar dan buang dokumennya', variant: 'danger',
        altLabel: 'Keluar, biarkan kosong', altVariant: 'warning', cancelLabel: 'Tetap di sini',
      });
      if (pilihan === null) return;
      if (pilihan === 'utama') {
        try {
          await apiRabHapus(tahun, id, version);
        } catch (e) {
          if (!(e instanceof RabApiError && e.kode === 'TIDAK_ADA')) notify('Dokumennya tidak jadi dibuang: sudah diubah dari tempat lain.', 'warning');
        }
      }
      onKembali();
      return;
    }
    if (await bolehTinggalkanHalaman('Tinggalkan dokumen ini?')) onKembali();
  };

  if (gagal) {
    return (
      <div className="flex-1 overflow-y-auto p-6">
        <div className="rounded-xl border border-[#E24B4A]/40 bg-[#E24B4A]/10 p-4 text-[13px] text-slate-800">{gagal}</div>
        <div className="mt-3"><PrimaButton variant="ghost" size="sm" iconLeft={<ChevronLeft size={13} />} onClick={onKembali}>Kembali ke daftar</PrimaButton></div>
      </div>
    );
  }
  if (!dokumen) return <div className="flex-1 p-6 text-[13px] text-slate-500">Memuat dokumen RAB…</div>;

  const petaKelompok = new Map(kelompok.filter(k => k.indeks >= 0).map(k => [k.indeks, k]));
  // Kedalaman tampil tiap baris + boleh-tidaknya sebuah kelompok dijadikan anak kelompok di atasnya.
  const dalamBaris: number[] = [];
  const bisaMasuk: boolean[] = [];
  let tingkatKini = 0;
  isi.forEach((b, i) => {
    const k = petaKelompok.get(i);
    if (k) { bisaMasuk[i] = k.tingkat <= tingkatKini && k.tingkat < BATAS_TINGKAT_RAB; tingkatKini = k.tingkat; dalamBaris[i] = k.tingkat; }
    else { bisaMasuk[i] = false; dalamBaris[i] = tingkatKini + 1; }
  });
  const tingkatTerdalam = kelompok.reduce((a, k) => Math.max(a, k.tingkat), 0);
  // Dokumen yang tinggal satu tingkat tidak punya apa pun untuk dilipat.
  const lipatan = tingkatTerdalam > 1 ? lipatRab(isi, tampilan) : null;
  const ringkas = lipatan !== null;
  const sumberPilihan = [...new Set([kop.sumber, ...(pagu?.perSumber.map(s => s.sumber) ?? [])].filter(Boolean))];
  const paguSaran = kop.sumber
    ? pagu?.perSumber.find(s => kunciSumber(s.sumber) === kunciSumber(kop.sumber))?.nilai ?? null
    : pagu?.total ?? null;
  const warnaSisa = banding.keadaan === 'lebih' ? 'text-[#E24B4A]' : banding.keadaan === 'pas' ? 'text-[#1D9E75]' : 'text-[#EF9F27]';
  const sebabFinalMati = kotor ? 'Simpan dulu perubahannya' : dokumen.yatim ? 'Sub kegiatannya tidak ada lagi di Rencana Aksi' : undefined;
  // Yang diunduh isi TERSIMPAN (sama dengan salinan Drive) — selama ada perubahan belum tersimpan tombolnya mati.
  const sebabUnduhMati = kotor ? 'Simpan dulu — unduhan memuat isi yang tersimpan' : !isi.some(adaIsi) ? 'Dokumen ini masih kosong' : undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto px-4 py-4 md:px-8">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void kembali()}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[12px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-700">
            <ChevronLeft className="h-3.5 w-3.5" /> Daftar RAB
          </button>
          <span className="text-slate-300">/</span>
          <span className="text-[14px] font-bold text-slate-800">{kop.judul.trim() || 'RAB utama'}</span>
          <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${final ? 'bg-[#1D9E75]/15 text-[#1D9E75]' : 'bg-[#EF9F27]/15 text-[#EF9F27]'}`}>
            {final ? 'Final' : 'Draf'}
          </span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{dokumen.jenis === 'PERUBAHAN' ? 'Perubahan' : 'Murni'}</span>
          {kotor && <span className="text-[11.5px] font-semibold text-[#EF9F27]">● Belum tersimpan</span>}
        </div>

        {final && (
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-[#1D9E75]/40 bg-[#1D9E75]/10 p-3 text-[12.5px] text-slate-800">
            <Lock className="h-4 w-4 shrink-0 text-[#1D9E75]" />
            <span className="min-w-0 flex-1 basis-64">
              Dokumen ini sudah final{dokumen.final_oleh ? `, difinalkan ${dokumen.final_oleh}` : ''}{dokumen.final_pada ? ` pada ${dokumen.final_pada}` : ''}. Isinya tidak bisa diubah.
            </span>
            {bolehBukaFinal && <PrimaButton variant="warning" size="sm" disabled={menyimpan} onClick={() => void bukaKembali()}>Buka kembali</PrimaButton>}
          </div>
        )}

        {dokumen.yatim && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-[#EF9F27]/40 bg-[#EF9F27]/10 p-3 text-[12.5px] text-slate-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF9F27]" />
            <span>Sub kegiatan dokumen ini tidak ada lagi di Rencana Aksi {tahun}. Isinya tetap bisa dibuka dan diubah, tetapi tidak dibandingkan dengan pagu mana pun.</span>
          </div>
        )}

        <div className="mb-3 grid gap-x-4 gap-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5 md:grid-cols-3">
          <div className="md:col-span-3">
            <div className="text-[11.5px] font-semibold text-slate-500">Sub kegiatan, dari Rencana Aksi</div>
            <div className="text-[13px] font-semibold text-slate-800">{dokumen.sub_kegiatan}</div>
            <div className="text-[12px] text-slate-500">{dokumen.program}{dokumen.kegiatan ? ` › ${dokumen.kegiatan}` : ''}</div>
          </div>
          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-500">Sub sub kegiatan (SSK)</span>
            <input type="text" maxLength={200} placeholder="Kosongkan untuk RAB utama" className={SEL} value={kop.judul} disabled={mati}
              onChange={e => setKop(k => ({ ...k, judul: e.target.value }))} />
          </label>
          <div className="ra-cascade-cell">
            <span className="text-[11.5px] font-semibold text-slate-500">Sumber dana</span>
            <SoftSelect value={kop.sumber} disabled={mati} onChange={v => setKop(k => ({ ...k, sumber: v }))}
              options={[{ value: '', label: 'Tidak dibedakan' }, ...sumberPilihan.map(s => ({ value: s, label: labelSumber(s) }))]} />
          </div>
          <div>
            <span className="text-[11.5px] font-semibold text-slate-500">Pagu dokumen (Rp)</span>
            <SelAngka nilai={kop.pagu} rupiah onUbah={n => setKop(k => ({ ...k, pagu: n }))} mati={mati} label="Pagu dokumen" />
            {!mati && paguSaran != null && paguSaran !== kop.pagu && (
              <button type="button" className="mt-1 cursor-pointer text-[11.5px] font-semibold text-[#EF9F27] hover:underline"
                onClick={() => setKop(k => ({ ...k, pagu: paguSaran }))}>
                Pakai pagu Renaksi{kop.sumber ? ` ${labelSumber(kop.sumber)}` : ''}: Rp {tulisRupiah(paguSaran)}
              </button>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {/* Hanya tabelnya yang bergulir mendatar; tombol tambah baris di bawahnya tetap di tempat. */}
          <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse">
            <thead>
              <tr className="bg-slate-50 text-left text-[11.5px] font-bold uppercase tracking-wide text-slate-500">
                <th className="w-14 px-2 py-2 text-center">No</th>
                <th className="px-2 py-2">Uraian</th>
                <th className="w-36 px-1 py-2 text-right">Volume</th>
                <th className="w-24 px-1 py-2">Satuan</th>
                <th className="w-36 px-1 py-2 text-right">Harga satuan</th>
                <th className="w-36 px-2 py-2 text-right">Jumlah (Rp)</th>
                <th className="w-36 px-1 py-2" />
              </tr>
            </thead>
            <tbody>
              {baris.map((b, i) => (lipatan && !lipatan.tampil[i] ? null : (
                <BarisTabel
                  key={b.kid} b={b} aksi={aksi} mati={mati} ringkas={ringkas}
                  nomor={(lipatan ? lipatan.kepala.get(i)?.nomor : petaKelompok.get(i)?.nomor) ?? ''}
                  totalKelompok={(lipatan ? lipatan.kepala.get(i)?.total : petaKelompok.get(i)?.total) ?? 0}
                  dalam={lipatan ? (b.tipe === 'KELOMPOK' ? 1 : 2) : dalamBaris[i] ?? 1} bisaMasuk={bisaMasuk[i] ?? false}
                  ingat={b.uraian.trim() || b.tipe === 'KELOMPOK' ? ingat.get(i) ?? '' : ''}
                  tampilRekening={tampilRekening} koefisienTerbuka={koefisienKid === b.kid}
                  pertama={i === 0} terakhir={i === baris.length - 1}
                  acuan={acuan} hargaLain={b.tipe === 'RINCIAN' ? hargaBerbeda(petaHarga, b) : null}
                  rekeningAsing={!!b.rekening_kode && kodeAsing.has(kunciKodeRekening(b.rekening_kode))}
                />
              )))}
              {baris.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-[13px] text-slate-500">
                  Dokumen ini masih kosong. Mulai dengan menambah kelompok, lalu rinciannya.
                </td></tr>
              )}
            </tbody>
          </table>
          </div>
          {(!mati || tingkatTerdalam > 1) && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 px-3 py-2.5">
              {tingkatTerdalam > 1 && (
                <div className="ra-cascade-cell w-56">
                  <SoftSelect<string> value={String(tampilan)} onChange={v => setTampilan(v === 'lengkap' || v === 'terdekat' ? v : Number(v))}
                    options={[
                      { value: 'lengkap', label: 'Tampilan: Lengkap' },
                      { value: 'terdekat', label: 'Ringkas: kelompok terdekat' },
                      ...Array.from({ length: tingkatTerdalam - 1 }, (_, n) => ({ value: String(n + 1), label: `Ringkas: tingkat ${n + 1}` })),
                    ]} />
                </div>
              )}
              {ringkas && <span className="text-[11.5px] text-slate-500">Tampilan ringkas melipat tingkat lain tanpa mengubah isinya. Susunan baris diubah di tampilan Lengkap.</span>}
            </div>
          )}
          {!mati && !ringkas && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 px-3 py-2.5">
              <PrimaButton variant="purple" size="sm" iconLeft={<FolderPlus size={13} />} onClick={() => aksi.sisip(null, 'KELOMPOK')}>Kelompok</PrimaButton>
              <PrimaButton variant="purple" size="sm" iconLeft={<Plus size={13} />} onClick={() => aksi.sisip(null, 'RINCIAN')}>Rincian</PrimaButton>
              <PrimaButton variant="ghost" size="sm" iconLeft={<FileUp size={13} />} onClick={() => setImporBuka(true)}>Impor berkas</PrimaButton>
              <PrimaButton variant="ghost" size="sm" iconLeft={<Copy size={13} />} onClick={() => setSalinBuka(true)}>Salin dari RAB lain</PrimaButton>
              <label className="ml-2 flex cursor-pointer items-center gap-1.5 text-[12px] text-slate-600">
                <input type="checkbox" checked={tampilRekening} disabled={isi.some(b => b.rekening_kode || b.rekening_nama)}
                  onChange={e => setRekeningDibuka(e.target.checked)} />
                Kode rekening
              </label>
              <span className="ml-auto text-[11.5px] text-slate-400">Enter = rincian baru · Ctrl+Enter = kelompok baru · Alt+↑↓ = pindah baris · tempel dari Excel di kolom uraian</span>
            </div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-200 bg-white px-4 py-2.5 md:px-8">
        <div>
          <div className="text-[11px] font-semibold text-slate-500">Pagu dokumen</div>
          <div className="text-[14px] font-bold tabular-nums text-slate-800" style={MONO}>{kop.pagu == null ? '—' : tulisRupiah(kop.pagu)}</div>
        </div>
        <div>
          <div className="text-[11px] font-semibold text-slate-500">Total RAB</div>
          <div className="text-[14px] font-bold tabular-nums text-slate-800" style={MONO}>{tulisRupiah(total)}</div>
        </div>
        {banding.keadaan !== 'tanpa-pagu' && (
          <div>
            <div className="text-[11px] font-semibold text-slate-500">{banding.keadaan === 'lebih' ? 'Melebihi pagu' : banding.keadaan === 'pas' ? 'Sisa' : 'Sisa pagu'}</div>
            <div className={`text-[14px] font-bold tabular-nums ${warnaSisa}`} style={MONO}>
              {banding.keadaan === 'pas' ? 'Pas' : tulisRupiah(Math.abs(banding.selisih))}
            </div>
          </div>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {!bolehUbah && <span className="text-[12px] text-slate-500">Izin Anda di menu RAB hanya melihat.</span>}
          <BukaDiDrive kunci={`renaksi:${tahun}:rab:${id}`} />
          <PrimaButton variant="ghost" iconLeft={<Download size={14} />} disabled={!!sebabUnduhMati} onClick={() => setUnduhBuka(true)} data-tooltip={sebabUnduhMati}>
            Unduh
          </PrimaButton>
          {!final && (
            <PrimaButton variant="primary" menulis iconLeft={<Save size={14} />} disabled={mati || !kotor} onClick={() => void simpan()}
              data-tooltip={!kotor ? 'Belum ada perubahan' : undefined}>
              {menyimpan ? 'Menyimpan…' : 'Simpan'}
            </PrimaButton>
          )}
          {!final && izinFinal !== 'tutup' && (
            <KunciMenu boleh={izinFinal === 'ubah'} sebab="Izin Anda di menu Finalisasi RAB hanya melihat.">
              <PrimaButton variant="success" menulis iconLeft={<Lock size={14} />} disabled={menyimpan || !!sebabFinalMati} onClick={() => void finalkan()}
                data-tooltip={sebabFinalMati}>
                Finalkan
              </PrimaButton>
            </KunciMenu>
          )}
        </div>
      </div>

      {imporBuka && (
        <RabImporModal subKegiatan={dokumen.sub_kegiatan} barisDiLayar={isi.filter(adaIsi).length} paguKosong={kop.pagu == null}
          onTutup={() => setImporBuka(false)}
          onMasuk={(dariBerkas, paguBerkas, nama) => {
            // Berhenti di form (L78): mengganti isi layar saja; sasaran, angka kunci, dan "asal" penggabungan tidak disentuh.
            setBaris(dariBerkas.map(b => ({ ...b, uid: uidBaris(), kid: kidBaru() })));
            if (paguBerkas != null) setKop(k => ({ ...k, pagu: paguBerkas }));
            setKoefisienKid(null); setImporBuka(false);
            notify(`Isi "${nama}" masuk ke layar. Periksa, lalu Simpan.`, 'info');
          }} />
      )}
      {salinBuka && (
        <RabSalinModal tahun={tahun} kecualiId={id} barisDiLayar={isi.filter(adaIsi).length} onTutup={() => setSalinBuka(false)}
          onMasuk={(dariLain, nama) => {
            // Sama dengan impor: isi layar saja yang berganti. Pagu dokumen ini tidak ikut disalin.
            setBaris(dariLain.map(b => ({ ...b, uid: uidBaris(), kid: kidBaru() })));
            setKoefisienKid(null); setSalinBuka(false);
            notify(`Isi "${nama}" disalin ke layar. Periksa, lalu Simpan.`, 'info');
          }} />
      )}
      {unduhBuka && (
        <RabUnduhModal dokumen={{ ...dokumen, ...bakukanKop(kop) }} baris={isi.filter(adaIsi)} kodeSub={dokumen.kode_sub}
          tampilanAwal={tampilan} tingkatTerdalam={tingkatTerdalam} onTutup={() => setUnduhBuka(false)} notify={notify} />
      )}
      {tanya && (
        <ModalBentrok bentrok={tanya.bentrok} oleh={tanya.terbaru.dokumen.diubah_oleh === namaSaya ? null : tanya.terbaru.dokumen.diubah_oleh}
          olehSaya={tanya.terbaru.dokumen.diubah_oleh === namaSaya} onBatal={() => setTanya(null)}
          onTerapkan={putusan => terapkanGabung(
            gabungRab(asal ?? { kop: kopDari(tanya.terbaru.dokumen), baris: tanya.terbaru.baris }, tanya.saya, { kop: kopDari(tanya.terbaru.dokumen), baris: tanya.terbaru.baris }, putusan),
            tanya.terbaru,
          )} />
      )}
    </div>
  );
}
