'use client';
// app/(dashboard)/rencana-aksi/_components/RabEditor.tsx — editor satu dokumen RAB sub kegiatan.
// Konsep: docs/konsep/renaksi/CONCEPT-renaksi-rab.md §10.3. Yang menulis ke server SATU tombol Simpan (L78);
// "belum tersimpan" dihitung dari isi layar terhadap isi tersimpan (L79b), bukan bendera yang disetel tangan.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ArrowDown, ArrowUp, Calculator, ChevronLeft, FolderPlus, Plus, Save, X } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import DeleteButton from '@/components/ui/DeleteButton';
import SoftSelect from '@/components/ui/SoftSelect';
import { confirmDialog } from '@/components/ui/ConfirmDialog';
import { useIngatkanBelumTersimpan, bolehTinggalkanHalaman } from '@/lib/shared/belum-tersimpan';
import { bacaDesimal, bersihkanKetikan, tulisDesimal } from '@/lib/shared/desimal';
import { kunciSumber, labelSumber, type Pagu } from '@/lib/renaksi/pagu';
import {
  BATAS_BARIS_RAB, BATAS_FAKTOR, alasanTolakRab, bacaRupiah, bandingPaguDokumen, barisBaru, hurufKelompok,
  jumlahRincian, kelompokkanRab, peringatanRab, sidikRab, totalRab, tulisKoefisien, tulisRupiah, volumeBaris,
  type BarisRab, type FaktorKoefisien, type KopRab,
} from '@/lib/renaksi/rab';
import type { DokumenRab } from '@/lib/data/renaksi-rab';
import { RabApiError, apiRabBaca, apiRabSaranRekening, apiRabSimpan } from '../_lib/api';

type Notify = (pesan: string, jenis?: 'success' | 'info' | 'warning' | 'error') => void;
type BarisForm = BarisRab & { kid: number };

const MONO = { fontFamily: '"JetBrains Mono", ui-monospace, monospace' } as const;
const SEL = 'w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[12.5px] text-slate-800 outline-none focus:border-[#EF9F27] disabled:opacity-60';
const lepasKid = (b: BarisForm): BarisRab => ({
  tipe: b.tipe, uraian: b.uraian, rekening_kode: b.rekening_kode, rekening_nama: b.rekening_nama, koefisien: b.koefisien,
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
  sisip: (sesudahKid: number | null, tipe: BarisRab['tipe']) => void;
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
function IsianRekening({ kode, nama, mati, onUbah }: {
  kode: string | null; nama: string | null; mati: boolean; onUbah: (kode: string | null, nama: string | null) => void;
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
    <div ref={kotak} className="mt-1 flex gap-1.5">
      <input
        type="text" aria-label="Kode rekening" placeholder="Kode rekening" maxLength={64}
        className={`${SEL} w-44 shrink-0`} style={MONO} value={kode ?? ''} disabled={mati}
        onChange={e => { onUbah(e.target.value || null, nama); cari(e.target.value, e.target); }}
        onBlur={() => window.setTimeout(tutup, 150)}
      />
      <input
        type="text" aria-label="Nama rekening" placeholder="Nama rekening" maxLength={255}
        className={SEL} value={nama ?? ''} disabled={mati}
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
    </div>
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
  tampilRekening: boolean; koefisienTerbuka: boolean; pertama: boolean; terakhir: boolean; aksi: Aksi;
}

const BarisTabel = memo(function BarisTabel({ b, nomor, totalKelompok, ingat, mati, tampilRekening, koefisienTerbuka, pertama, terakhir, aksi }: PropsBaris) {
  const tombolBaris = !mati && (
    <div className="flex items-center justify-end gap-0.5">
      <button type="button" aria-label="Naikkan baris" disabled={pertama} onClick={() => aksi.geser(b.kid, -1)}
        className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-[#EF9F27]/10 disabled:cursor-default disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
      <button type="button" aria-label="Turunkan baris" disabled={terakhir} onClick={() => aksi.geser(b.kid, 1)}
        className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-[#EF9F27]/10 disabled:cursor-default disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
      <DeleteButton aria-label="Hapus baris" onClick={() => aksi.hapus(b.kid)} />
    </div>
  );
  const tekan = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || mati) return;
    e.preventDefault();
    aksi.sisip(b.kid, e.ctrlKey || e.metaKey ? 'KELOMPOK' : 'RINCIAN');
  };

  if (b.tipe === 'KELOMPOK') {
    return (
      <tr className="border-t border-slate-200 bg-[#EF9F27]/10">
        <td className="px-2 py-1.5 text-center text-[12.5px] font-bold text-slate-700">{nomor}</td>
        <td className="px-2 py-1.5" colSpan={4}>
          <input type="text" data-rab-uraian={b.kid} aria-label="Nama kelompok" placeholder="Nama kelompok, misalnya Media Promosi Kesehatan"
            maxLength={500} className={`${SEL} font-bold`} value={b.uraian} disabled={mati}
            onChange={e => aksi.ubah(b.kid, { uraian: e.target.value })} onKeyDown={tekan} />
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
      <td className="px-2 py-1.5">
        <input type="text" data-rab-uraian={b.kid} aria-label="Uraian rincian" placeholder="Uraian belanja" maxLength={500}
          className={SEL} value={b.uraian} disabled={mati}
          onChange={e => aksi.ubah(b.kid, { uraian: e.target.value })} onKeyDown={tekan} />
        {tampilRekening && (
          <IsianRekening kode={b.rekening_kode} nama={b.rekening_nama} mati={mati}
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
      </td>
      <td className="px-2 py-2.5 text-right text-[12.5px] tabular-nums text-slate-800" style={MONO}>{jumlah == null ? '—' : tulisRupiah(jumlah)}</td>
      <td className="px-1 py-1.5">{tombolBaris}</td>
    </tr>
  );
});

export default function RabEditor({ tahun, id, bolehUbah, paguRenaksi, notify, onKembali }: {
  tahun: number; id: number; bolehUbah: boolean;
  /** Pagu Renaksi sub kegiatan dokumen ini pada jenisnya (murni/berlaku); null = belum berpagu. */
  paguRenaksi: Pagu | null;
  notify: Notify; onKembali: () => void;
}) {
  const [dokumen, setDokumen] = useState<DokumenRab | null>(null);
  const [gagal, setGagal] = useState('');
  const [kop, setKop] = useState<KopRab>({ judul: '', sumber: '', pagu: null, catatan: null });
  const [baris, setBaris] = useState<BarisForm[]>([]);
  const [dasar, setDasar] = useState('');
  const [version, setVersion] = useState(0);
  const [menyimpan, setMenyimpan] = useState(false);
  const [rekeningDibuka, setRekeningDibuka] = useState(false);
  const [koefisienKid, setKoefisienKid] = useState<number | null>(null);
  const [muatKe, setMuatKe] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    void (async () => {
      try {
        const isi = await apiRabBaca(tahun, id, ctrl.signal);
        const form = isi.baris.map(b => ({ ...b, kid: kidBaru() }));
        const k: KopRab = { judul: isi.dokumen.judul, sumber: isi.dokumen.sumber, pagu: isi.dokumen.pagu, catatan: isi.dokumen.catatan };
        setDokumen(isi.dokumen); setKop(k); setBaris(form); setVersion(isi.dokumen.version);
        setDasar(sidikRab(k, isi.baris)); setGagal('');
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setGagal((e as Error).message || 'Dokumen RAB gagal dimuat.');
      }
    })();
    return () => ctrl.abort();
  }, [tahun, id, muatKe]);

  const isi = useMemo(() => baris.map(lepasKid), [baris]);
  const kotor = dokumen !== null && sidikRab(kop, isi.filter(adaIsi)) !== dasar;
  useIngatkanBelumTersimpan(kotor ? 'Dokumen RAB ini punya perubahan yang belum disimpan.' : null);

  const mati = !bolehUbah || dokumen?.status === 'FINAL' || menyimpan;
  const kelompok = useMemo(() => kelompokkanRab(isi), [isi]);
  const total = useMemo(() => totalRab(isi), [isi]);
  const ingat = useMemo(() => {
    const peta = new Map<number, string>();
    for (const p of peringatanRab(isi)) if (!peta.has(p.indeks)) peta.set(p.indeks, p.pesan);
    return peta;
  }, [isi]);
  const banding = bandingPaguDokumen(total, kop.pagu);
  const tampilRekening = rekeningDibuka || isi.some(b => b.rekening_kode || b.rekening_nama);

  const aksi = useMemo<Aksi>(() => ({
    ubah: (kid, tambal) => setBaris(prev => prev.map(b => (b.kid === kid ? { ...b, ...tambal } : b))),
    hapus: kid => setBaris(prev => prev.filter(b => b.kid !== kid)),
    geser: (kid, arah) => setBaris(prev => {
      const i = prev.findIndex(b => b.kid === kid);
      const j = i + arah;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const baru = [...prev];
      [baru[i], baru[j]] = [baru[j], baru[i]];
      return baru;
    }),
    sisip: (sesudahKid, tipe) => {
      const kid = kidBaru();
      setBaris(prev => {
        if (prev.length >= BATAS_BARIS_RAB) return prev;
        const i = sesudahKid == null ? prev.length - 1 : prev.findIndex(b => b.kid === sesudahKid);
        const baru = [...prev];
        baru.splice(i + 1, 0, { ...barisBaru(tipe), kid });
        return baru;
      });
      window.setTimeout(() => document.querySelector<HTMLInputElement>(`[data-rab-uraian="${kid}"]`)?.focus(), 30);
    },
    bukaKoefisien: kid => setKoefisienKid(kid),
  }), []);

  async function simpan(force = false): Promise<void> {
    if (!dokumen) return;
    const bersih = isi.filter(adaIsi);
    const tolak = alasanTolakRab(kop, bersih);
    if (tolak) { notify(tolak, 'error'); return; }
    setMenyimpan(true);
    try {
      const h = await apiRabSimpan({ id, tahun, expected_version: version, ...kop, baris: bersih, ...(force ? { force: true } : {}) });
      setVersion(h.version);
      setDasar(sidikRab(kop, bersih));
      setBaris(prev => prev.filter(adaIsi));
      notify(h.berubah ? `RAB tersimpan. Total Rp ${tulisRupiah(h.total)}.` : 'Tidak ada yang berubah, jadi tidak ada yang ditulis.', h.berubah ? 'success' : 'info');
    } catch (e) {
      if (e instanceof RabApiError && e.kode === 'BARIS_BERKURANG') {
        const lanjut = await confirmDialog({
          title: 'Baris RAB akan berkurang banyak',
          message: `Tersimpan sekarang ${Number(e.data.existing ?? 0)} baris, yang akan ditulis ${Number(e.data.incoming ?? 0)} baris. `
            + 'Simpan mengganti seluruh isi dokumen, dan RAB belum punya riwayat untuk mengembalikannya. Kalau tabelnya tadi belum selesai termuat, batalkan lalu muat ulang.',
          variant: 'danger', confirmLabel: 'Ya, simpan apa adanya',
        });
        if (lanjut) { setMenyimpan(false); await simpan(true); return; }
      } else if (e instanceof RabApiError && e.kode === 'VERSION_CONFLICT') {
        const muat = await confirmDialog({
          title: 'Dokumen ini sudah disimpan orang lain',
          message: 'Isi di layar Anda berpijak pada versi lama, jadi tidak bisa disimpan. Muat versi terbaru? Ketikan Anda di layar ini akan hilang.',
          variant: 'danger', confirmLabel: 'Muat versi terbaru', cancelLabel: 'Tetap di sini',
        });
        if (muat) setMuatKe(n => n + 1);
      } else {
        notify((e as Error).message || 'RAB gagal disimpan.', 'error');
      }
    } finally {
      setMenyimpan(false);
    }
  }

  const kembali = async () => { if (await bolehTinggalkanHalaman('Tinggalkan dokumen ini?')) onKembali(); };

  if (gagal) {
    return (
      <div className="flex-1 overflow-y-auto p-6">
        <div className="rounded-xl border border-[#E24B4A]/40 bg-[#E24B4A]/10 p-4 text-[13px] text-slate-800">{gagal}</div>
        <div className="mt-3"><PrimaButton variant="ghost" size="sm" iconLeft={<ChevronLeft size={13} />} onClick={onKembali}>Kembali ke daftar</PrimaButton></div>
      </div>
    );
  }
  if (!dokumen) return <div className="flex-1 p-6 text-[13px] text-slate-500">Memuat dokumen RAB…</div>;

  const nomorKelompok = new Map(kelompok.filter(k => k.indeks >= 0).map(k => [k.indeks, k]));
  const sumberPilihan = [...new Set([kop.sumber, ...(paguRenaksi?.perSumber.map(s => s.sumber) ?? [])].filter(Boolean))];
  const paguSaran = kop.sumber
    ? paguRenaksi?.perSumber.find(s => kunciSumber(s.sumber) === kunciSumber(kop.sumber))?.nilai ?? null
    : paguRenaksi?.total ?? null;
  const warnaSisa = banding.keadaan === 'lebih' ? 'text-[#E24B4A]' : banding.keadaan === 'pas' ? 'text-[#1D9E75]' : 'text-[#EF9F27]';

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
          <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${dokumen.status === 'FINAL' ? 'bg-[#1D9E75]/15 text-[#1D9E75]' : 'bg-[#EF9F27]/15 text-[#EF9F27]'}`}>
            {dokumen.status === 'FINAL' ? 'Final' : 'Draf'}
          </span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{dokumen.jenis === 'PERUBAHAN' ? 'Perubahan' : 'Murni'}</span>
          {kotor && <span className="text-[11.5px] font-semibold text-[#EF9F27]">● Belum tersimpan</span>}
        </div>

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
            <span className="text-[11.5px] font-semibold text-slate-500">Judul rangkaian</span>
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
          <table className="w-full min-w-[860px] border-collapse">
            <thead>
              <tr className="bg-slate-50 text-left text-[11.5px] font-bold uppercase tracking-wide text-slate-500">
                <th className="w-10 px-2 py-2 text-center">No</th>
                <th className="px-2 py-2">Uraian</th>
                <th className="w-36 px-1 py-2 text-right">Volume</th>
                <th className="w-24 px-1 py-2">Satuan</th>
                <th className="w-36 px-1 py-2 text-right">Harga satuan</th>
                <th className="w-36 px-2 py-2 text-right">Jumlah (Rp)</th>
                <th className="w-24 px-1 py-2" />
              </tr>
            </thead>
            <tbody>
              {baris.map((b, i) => (
                <BarisTabel
                  key={b.kid} b={b} aksi={aksi} mati={mati}
                  nomor={nomorKelompok.has(i) ? hurufKelompok(nomorKelompok.get(i)!.nomor) : ''}
                  totalKelompok={nomorKelompok.get(i)?.total ?? 0}
                  ingat={b.uraian.trim() || b.tipe === 'KELOMPOK' ? ingat.get(i) ?? '' : ''}
                  tampilRekening={tampilRekening} koefisienTerbuka={koefisienKid === b.kid}
                  pertama={i === 0} terakhir={i === baris.length - 1}
                />
              ))}
              {baris.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-[13px] text-slate-500">
                  Dokumen ini masih kosong. Mulai dengan menambah kelompok, lalu rinciannya.
                </td></tr>
              )}
            </tbody>
          </table>
          </div>
          {!mati && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 px-3 py-2.5">
              <PrimaButton variant="purple" size="sm" iconLeft={<FolderPlus size={13} />} onClick={() => aksi.sisip(null, 'KELOMPOK')}>Kelompok</PrimaButton>
              <PrimaButton variant="purple" size="sm" iconLeft={<Plus size={13} />} onClick={() => aksi.sisip(null, 'RINCIAN')}>Rincian</PrimaButton>
              <label className="ml-2 flex cursor-pointer items-center gap-1.5 text-[12px] text-slate-600">
                <input type="checkbox" checked={tampilRekening} disabled={isi.some(b => b.rekening_kode || b.rekening_nama)}
                  onChange={e => setRekeningDibuka(e.target.checked)} />
                Kode rekening
              </label>
              <span className="ml-auto text-[11.5px] text-slate-400">Enter = rincian baru di bawahnya · Ctrl+Enter = kelompok baru</span>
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
        <div className="ml-auto flex items-center gap-2">
          {!bolehUbah && <span className="text-[12px] text-slate-500">Izin Anda di menu RAB hanya melihat.</span>}
          <PrimaButton variant="primary" menulis iconLeft={<Save size={14} />} disabled={mati || !kotor} onClick={() => void simpan()}
            data-tooltip={dokumen.status === 'FINAL' ? 'Dokumen sudah final' : !kotor ? 'Belum ada perubahan' : undefined}>
            {menyimpan ? 'Menyimpan…' : 'Simpan'}
          </PrimaButton>
        </div>
      </div>
    </div>
  );
}
