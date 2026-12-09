'use client';
// app/(dashboard)/rencana-aksi/_components/RabPanel.tsx — daftar RAB sub kegiatan (konsep §10.2).
// Sub kegiatan dan pagunya dibaca dari Renaksi; pembanding pagu lewat `ringkasSub` (lib/renaksi/rab.ts), aturan
// yang sama untuk kartu ringkas, pita "melebihi pagu", dan saringan.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ChevronDown, ChevronRight, Copy, FileSpreadsheet, FileText, FileUp, Plus, Search } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import DeleteButton from '@/components/ui/DeleteButton';
import SoftSelect from '@/components/ui/SoftSelect';
import { confirmDialog } from '@/components/ui/ConfirmDialog';
import BukaDiDrive from '@/components/drive/BukaDiDrive';
import { kunciSumber, labelSumber, paguSubKegiatan, tulisPerSumber, type Pagu } from '@/lib/renaksi/pagu';
import {
  PANJANG_JUDUL_RAB, bacaRupiah, jenisTujuanSalin, kunciSubRab, ringkasSub, sskSudahDipakai, subMelebihiPagu, totalRab, tulisRupiah,
  type JenisRab, type RingkasSub,
} from '@/lib/renaksi/rab';
import { subDariKop } from '@/lib/renaksi/rab-impor';
import type { DokumenRab } from '@/lib/data/renaksi-rab';
import type { RaRow } from '../_lib/types';
import { subRekapRab } from '@/lib/renaksi/rab-cetak';
import { buatWorkbookRekapRab } from '@/lib/renaksi/rab-ekspor';
import { apiList, apiPaguPerubahan, apiRabBaca, apiRabBuat, apiRabDaftar, apiRabHapus, apiRabSemua } from '../_lib/api';
import RabEditor, { type IsiAwalRab } from './RabEditor';
import RabImporModal from './RabImporModal';
import RabSalinModal from './RabSalinModal';
import { simpanBerkas } from './RabUnduhModal';

type Notify = (pesan: string, jenis?: 'success' | 'info' | 'warning' | 'error') => void;
type Saring = 'semua' | 'belum' | 'draf' | 'final' | 'lebih' | 'yatim';
/** Dokumen yang sedang dibuka + identitas sub kegiatannya (dokumen yang baru dibuat belum ada di daftar). */
interface Terbuka {
  tahun: number; id: number; program: string; kegiatan: string; sub_kegiatan: string; jenis: JenisRab;
  /** Baru dibuat di sesi ini, dan isi awal yang dibawanya ke layar editor. */
  baru?: boolean; isiAwal?: IsiAwalRab | null;
}

const MONO = { fontFamily: '"JetBrains Mono", ui-monospace, monospace' } as const;
const ISIAN = 'w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-[13px] text-slate-800 outline-none focus:border-[#EF9F27]';
const namaDokumen = (d: Pick<DokumenRab, 'judul'>) => d.judul.trim() || 'RAB utama';

interface SubDaftar {
  kunci: string;
  program: string;
  kegiatan: string;
  sub_kegiatan: string;
  pagu: Pagu | null;
  dokumen: DokumenRab[];
  ringkas: RingkasSub;
}

/** Sub kegiatan Renaksi tahun itu + dokumen RAB-nya pada satu jenis; dokumen tanpa sub kegiatan = yatim. */
function susunDaftar(subRows: readonly RaRow[], dokumen: readonly DokumenRab[], jenis: JenisRab): { sub: SubDaftar[]; yatim: DokumenRab[] } {
  const perKunci = new Map<string, DokumenRab[]>();
  for (const d of dokumen) {
    if (d.jenis !== jenis) continue;
    const k = kunciSubRab(d.program, d.kegiatan, d.sub_kegiatan);
    perKunci.set(k, [...(perKunci.get(k) ?? []), d]);
  }
  const sub = paguSubKegiatan(subRows, jenis === 'MURNI' ? 'murni' : 'berlaku').map(s => {
    const kunci = kunciSubRab(s.program, s.kegiatan, s.sub_kegiatan);
    const milik = perKunci.get(kunci) ?? [];
    perKunci.delete(kunci);
    return { kunci, program: s.program, kegiatan: s.kegiatan, sub_kegiatan: s.sub_kegiatan, pagu: s.pagu, dokumen: milik, ringkas: ringkasSub(kunci, milik, s.pagu) };
  });
  sub.sort((a, b) => a.program.localeCompare(b.program, 'id') || a.kegiatan.localeCompare(b.kegiatan, 'id') || a.sub_kegiatan.localeCompare(b.sub_kegiatan, 'id'));
  return { sub, yatim: [...perKunci.values()].flat() };
}

function Kartu({ label, nilai, keterangan, warna }: { label: string; nilai: string; keterangan?: string; warna?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-3">
      <div className="text-[11.5px] font-semibold text-slate-500">{label}</div>
      <div className={`mt-0.5 text-[17px] font-bold tabular-nums ${warna ?? 'text-slate-800'}`} style={MONO}>{nilai}</div>
      {keterangan && <div className="mt-0.5 text-[11.5px] text-slate-500">{keterangan}</div>}
    </div>
  );
}

function Lencana({ status }: { status: DokumenRab['status'] }) {
  return (
    <span className={`rounded-md px-1.5 py-0.5 text-[10.5px] font-bold ${status === 'FINAL' ? 'bg-[#1D9E75]/15 text-[#1D9E75]' : 'bg-[#EF9F27]/15 text-[#EF9F27]'}`}>
      {status === 'FINAL' ? 'Final' : 'Draf'}
    </span>
  );
}

function BarisDokumen({ d, bolehUbah, menyalin, onBuka, onHapus, onSalin }: {
  d: DokumenRab; bolehUbah: boolean; menyalin: boolean; onBuka: () => void; onHapus: () => void; onSalin: () => void;
}) {
  const lebih = d.pagu != null && d.total > d.pagu;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 py-2 pl-3 pr-1 md:pl-9">
      <div className="min-w-0 flex-1 basis-56">
        <div className="flex flex-wrap items-center gap-1.5">
          <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="text-[13px] font-semibold text-slate-800">{namaDokumen(d)}</span>
          <Lencana status={d.status} />
          {d.sumber && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-600">{labelSumber(d.sumber)}</span>}
        </div>
        <div className="mt-0.5 text-[11.5px] text-slate-500">
          {d.rincian} rincian{d.diubah_pada ? ` · diubah ${d.diubah_pada}${d.diubah_oleh ? ` oleh ${d.diubah_oleh}` : ''}` : ''}
        </div>
      </div>
      <div className="text-right">
        <div className="text-[10.5px] font-semibold text-slate-500">Pagu dokumen</div>
        <div className="text-[12.5px] tabular-nums text-slate-700" style={MONO}>{d.pagu == null ? '—' : tulisRupiah(d.pagu)}</div>
      </div>
      <div className="text-right">
        <div className="text-[10.5px] font-semibold text-slate-500">Total RAB</div>
        <div className={`text-[12.5px] font-bold tabular-nums ${lebih ? 'text-[#E24B4A]' : 'text-slate-800'}`} style={MONO}>{tulisRupiah(d.total)}</div>
      </div>
      <div className="flex items-center gap-1.5">
        <BukaDiDrive kunci={`renaksi:${d.tahun}:rab:${d.id}`} ringkas posTooltip="left" />
        {bolehUbah && (
          <PrimaButton variant="ghost" size="sm" menulis iconLeft={<Copy size={13} />} disabled={menyalin || d.rincian === 0} onClick={onSalin}
            data-tooltip={d.rincian === 0 ? 'Dokumen ini belum punya rincian untuk disalin' : 'Buat dokumen baru berisi salinan dokumen ini, misalnya RAB Perubahan-nya'} data-tooltip-pos="left">
            {menyalin ? 'Memuat…' : 'Salin'}
          </PrimaButton>
        )}
        <PrimaButton variant="ghost" size="sm" onClick={onBuka}>{d.status === 'FINAL' || !bolehUbah ? 'Buka' : 'Lanjutkan'}</PrimaButton>
        {bolehUbah && d.status === 'DRAFT' && <DeleteButton aria-label={`Hapus dokumen ${namaDokumen(d)}`} onClick={onHapus} />}
      </div>
    </div>
  );
}

/**
 * Yang dibawa saat form Buat RAB dibuka. Tiga pintu memakai form yang sama (konsep §23): tombol Buat RAB di baris sub
 * kegiatan, Impor berkas di atas daftar, dan Salin di baris dokumen. Ketiganya membuat dokumen lewat jalur Buat yang
 * ada; isi awalnya baru masuk ke LAYAR editor dan ditulis tombol Simpan di sana (L78).
 */
interface RencanaBuat {
  /** Sub kegiatan tujuan; null = belum dipilih. */
  subKunci: string | null;
  /** Dibuka dari baris sub kegiatannya: tujuannya tidak ditawarkan untuk diganti. */
  subTetap: boolean;
  jenis: JenisRab;
  judul: string;
  sumber: string;
  isi: IsiAwalRab | null;
  /** Langsung membuka pemilih berkas. */
  bukaImpor?: boolean;
}

function ModalBuat({ tahun, awal, subRows, dokumen, perubahanAktif, onTutup, onJadi, notify }: {
  tahun: number; awal: RencanaBuat; subRows: readonly RaRow[]; dokumen: readonly DokumenRab[]; perubahanAktif: boolean;
  onTutup: () => void; onJadi: (id: number, sub: SubDaftar, jenis: JenisRab, isi: IsiAwalRab | null) => void; notify: Notify;
}) {
  const [jenis, setJenis] = useState<JenisRab>(awal.jenis);
  const [subKunci, setSubKunci] = useState(awal.subKunci);
  const [dariKop, setDariKop] = useState(false);
  const [judul, setJudul] = useState(awal.judul);
  const [sumberPilih, setSumberPilih] = useState(awal.sumber);
  const [pagu, setPagu] = useState('');
  const [isi, setIsi] = useState<IsiAwalRab | null>(awal.isi);
  const [anak, setAnak] = useState<'impor' | 'salin' | null>(awal.bukaImpor ? 'impor' : null);
  const [sibuk, setSibuk] = useState(false);

  // Pagu dan dokumen pembanding ikut versi yang dipilih: murni → pagu murni, perubahan → pagu yang berlaku.
  const daftarSub = useMemo(() => susunDaftar(subRows, dokumen, jenis).sub, [subRows, dokumen, jenis]);
  const sub = daftarSub.find(s => s.kunci === subKunci) ?? null;
  const sumberPilihan = (sub?.pagu?.perSumber ?? []).filter(s => s.sumber);
  const sumber = sumberPilihan.some(s => kunciSumber(s.sumber) === kunciSumber(sumberPilih)) ? sumberPilih : '';
  const paguSaran = sumber ? sub?.pagu?.perSumber.find(s => kunciSumber(s.sumber) === kunciSumber(sumber))?.nilai ?? null : sub?.pagu?.total ?? null;
  const kembar = !!sub && sskSudahDipakai(sub.dokumen, judul);
  const tertutup = jenis === 'PERUBAHAN' && !perubahanAktif;
  const rincianIsi = isi ? isi.baris.filter(b => b.tipe === 'RINCIAN').length : 0;

  const buat = async () => {
    if (sibuk || !sub || kembar || tertutup) return;
    setSibuk(true);
    try {
      const id = await apiRabBuat({
        tahun, program: sub.program, kegiatan: sub.kegiatan, sub_kegiatan: sub.sub_kegiatan, jenis,
        judul: judul.trim(), sumber, pagu: bacaRupiah(pagu),
      });
      onJadi(id, sub, jenis, isi);
    } catch (e) {
      notify((e as Error).message || 'Dokumen RAB gagal dibuat.', 'error');
      setSibuk(false);
    }
  };

  const wadah = typeof document === 'undefined' ? null : document.querySelector('.ra-scope') ?? document.body;
  if (!wadah) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#0f172a]/70" onClick={sibuk ? undefined : onTutup} />
      <div className="relative max-h-full w-full max-w-md overflow-y-auto rounded-2xl border border-slate-100 bg-white shadow-2xl" role="dialog" aria-label="Buat RAB">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#7C5CFC] to-[#378ADD]" />
        <div className="space-y-3.5 p-5">
          <div>
            <h3 className="text-base font-bold text-slate-800">Buat RAB {jenis === 'PERUBAHAN' ? 'Perubahan' : 'Murni'} {tahun}</h3>
            {awal.subTetap && sub && (
              <>
                <p className="mt-1 text-[12.5px] font-semibold text-slate-700">{sub.sub_kegiatan}</p>
                <p className="text-[11.5px] text-slate-500">{sub.program}{sub.kegiatan ? ` › ${sub.kegiatan}` : ''}</p>
              </>
            )}
          </div>
          {!awal.subTetap && perubahanAktif && (
            <div>
              <span className="block text-[11.5px] font-semibold text-slate-500">Versi</span>
              <div className="mt-1 inline-flex overflow-hidden rounded-lg border border-slate-200">
                {(['MURNI', 'PERUBAHAN'] as const).map(j => (
                  <button key={j} type="button" onClick={() => setJenis(j)} aria-pressed={jenis === j}
                    className={`cursor-pointer px-3 py-1.5 text-[12px] font-bold ${jenis === j ? 'bg-[#EF9F27]/15 text-[#EF9F27]' : 'text-slate-500 hover:text-[#EF9F27]'}`}>
                    {j === 'MURNI' ? 'Murni' : 'Perubahan'}
                  </button>
                ))}
              </div>
            </div>
          )}
          {!awal.subTetap && (
            <div className="ra-cascade-cell">
              <span className="text-[11.5px] font-semibold text-slate-500">Sub kegiatan</span>
              <SoftSelect value={subKunci ?? ''} onChange={v => { setSubKunci(v || null); setDariKop(false); }}
                options={[{ value: '', label: 'Pilih sub kegiatan' }, ...daftarSub.map(s => ({ value: s.kunci, label: s.sub_kegiatan }))]} />
              {sub && <span className="mt-1 block text-[11.5px] text-slate-500">{sub.program}{sub.kegiatan ? ` › ${sub.kegiatan}` : ''}</span>}
              {dariKop && sub && <span className="mt-0.5 block text-[11.5px] text-[#BA7517]">Dipilih dari nama sub kegiatan di berkas. Periksa lagi sebelum membuat.</span>}
            </div>
          )}
          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-500">Sub sub kegiatan (SSK)</span>
            <input type="text" autoFocus maxLength={PANJANG_JUDUL_RAB} className={ISIAN} value={judul} onChange={e => setJudul(e.target.value)}
              placeholder={sub?.dokumen.length ? 'Misalnya Promosi Kesehatan Jiwa' : 'Kosongkan untuk RAB utama sub kegiatan ini'}
              onKeyDown={e => { if (e.key === 'Enter') void buat(); }} />
            {kembar && (
              <span className="mt-1 block text-[11.5px] text-[#BA7517]">
                {judul.trim()
                  ? `Sub kegiatan ini sudah punya RAB ${jenis === 'PERUBAHAN' ? 'Perubahan' : 'Murni'} untuk sub sub kegiatan itu. Pakai nama lain.`
                  : 'Sub kegiatan ini sudah punya RAB tanpa sub sub kegiatan. Isi sub sub kegiatannya supaya keduanya bisa dibedakan.'}
              </span>
            )}
          </label>
          {sumberPilihan.length > 0 && (
            <div className="ra-cascade-cell">
              <span className="text-[11.5px] font-semibold text-slate-500">Sumber dana</span>
              <SoftSelect value={sumber} onChange={setSumberPilih}
                options={[{ value: '', label: 'Tidak dibedakan' }, ...sumberPilihan.map(s => ({ value: s.sumber, label: `${labelSumber(s.sumber)} · Rp ${tulisRupiah(s.nilai)}` }))]} />
            </div>
          )}
          <label className="block">
            <span className="text-[11.5px] font-semibold text-slate-500">Pagu dokumen (Rp), boleh diisi nanti</span>
            <input type="text" inputMode="numeric" className={`${ISIAN} text-right tabular-nums`} style={MONO} value={pagu}
              onChange={e => setPagu(tulisRupiah(bacaRupiah(e.target.value)))} onKeyDown={e => { if (e.key === 'Enter') void buat(); }} />
            {paguSaran != null && bacaRupiah(pagu) !== paguSaran && (
              <button type="button" className="mt-1 cursor-pointer text-[11.5px] font-semibold text-[#EF9F27] hover:underline" onClick={() => setPagu(tulisRupiah(paguSaran))}>
                Pakai pagu Renaksi{sumber ? ` ${labelSumber(sumber)}` : ''}: Rp {tulisRupiah(paguSaran)}
              </button>
            )}
          </label>
          <div>
            <span className="block text-[11.5px] font-semibold text-slate-500">Isi awal</span>
            {isi ? (
              <div className="mt-1 rounded-lg border border-[#1D9E75]/40 bg-[#1D9E75]/10 px-2.5 py-2 text-[12px] text-slate-800">
                <div className="font-semibold">{isi.nama}</div>
                <div className="mt-0.5">
                  {rincianIsi} rincian, total <span style={MONO}>Rp&nbsp;{tulisRupiah(totalRab(isi.baris)) || '0'}</span>. Isinya masuk ke layar dokumen baru dan baru tersimpan sesudah Anda menekan Simpan di sana.
                </div>
                <button type="button" className="mt-1 cursor-pointer text-[11.5px] font-semibold text-[#EF9F27] hover:underline" onClick={() => setIsi(null)}>Kosongkan isi awal</button>
              </div>
            ) : (
              <p className="mt-1 text-[12px] text-slate-500">Kosong. Rinciannya diketik sendiri, atau diambil dari:</p>
            )}
            <div className="mt-1.5 flex flex-wrap gap-2">
              <PrimaButton variant="ghost" size="sm" iconLeft={<FileUp size={13} />} disabled={sibuk} onClick={() => setAnak('impor')}>{isi ? 'Ganti dengan berkas' : 'Berkas'}</PrimaButton>
              <PrimaButton variant="ghost" size="sm" iconLeft={<Copy size={13} />} disabled={sibuk} onClick={() => setAnak('salin')}>{isi ? 'Ganti dengan RAB lain' : 'RAB lain'}</PrimaButton>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-3">
            <PrimaButton variant="ghost" size="sm" disabled={sibuk} onClick={onTutup}>Batal</PrimaButton>
            <PrimaButton variant="purple" size="sm" menulis disabled={sibuk || !sub || kembar || tertutup} onClick={() => void buat()}
              data-tooltip={!sub ? 'Pilih sub kegiatannya dulu' : tertutup ? 'Anggaran perubahan tahun ini belum dimulai' : kembar ? 'Sub sub kegiatannya sudah dipakai' : undefined} data-tooltip-pos="left">
              {sibuk ? 'Membuat…' : isi ? 'Buat dan periksa isinya' : 'Buat dan isi'}
            </PrimaButton>
          </div>
        </div>
      </div>
      {anak === 'impor' && (
        <RabImporModal subKegiatan={sub?.sub_kegiatan ?? null} barisDiLayar={0} paguKosong={!pagu.trim()} labelMasuk="Pakai isi berkas ini"
          onTutup={() => setAnak(null)}
          onMasuk={(baris, paguBerkas, nama, kop) => {
            setIsi({ baris, nama });
            if (paguBerkas != null) setPagu(tulisRupiah(paguBerkas));
            const dariBerkas = sub ? null : subDariKop(kop, daftarSub);
            if (dariBerkas) { setSubKunci(dariBerkas.kunci); setDariKop(true); }
            setAnak(null);
          }} />
      )}
      {anak === 'salin' && (
        <RabSalinModal tahun={tahun} kecualiId={0} barisDiLayar={0} onTutup={() => setAnak(null)}
          onMasuk={(baris, nama) => { setIsi({ baris, nama }); setAnak(null); }} />
      )}
    </div>,
    wadah,
  );
}

export default function RabPanel({ tahun, bolehUbah, izinFinal, bolehBukaFinal, namaSaya, notify }: {
  tahun: number; bolehUbah: boolean; namaSaya: string;
  /** Menu Finalisasi RAB untuk akun ini (lihat RabEditor). */
  izinFinal: 'tutup' | 'lihat' | 'ubah'; bolehBukaFinal: boolean;
  notify: Notify;
}) {
  const [subRows, setSubRows] = useState<RaRow[]>([]);
  const [dokumen, setDokumen] = useState<DokumenRab[]>([]);
  const [perubahanAktif, setPerubahanAktif] = useState(false);
  const [dimuat, setDimuat] = useState<number | null>(null);
  const [gagal, setGagal] = useState('');
  const [muatKe, setMuatKe] = useState(0);
  const [pilihJenis, setPilihJenis] = useState<JenisRab | null>(null);
  const [saring, setSaring] = useState<Saring>('semua');
  const [cari, setCari] = useState('');
  const [dilipat, setDilipat] = useState<ReadonlySet<string>>(new Set());
  const [rencana, setRencana] = useState<RencanaBuat | null>(null);
  const [menyalin, setMenyalin] = useState<number | null>(null);
  const [buka, setBuka] = useState<Terbuka | null>(null);
  const [menyusunRekap, setMenyusunRekap] = useState(false);

  // Rekap setahun: dokumen & sub kegiatan dimuat SEGAR bersama-sama, supaya lembar Rekap dan lembar tiap dokumen
  // berasal dari keadaan yang sama (daftar di layar bisa sudah beberapa menit umurnya).
  const unduhRekap = async () => {
    if (menyusunRekap) return;
    setMenyusunRekap(true);
    try {
      const [semua, sub] = await Promise.all([apiRabSemua(tahun), apiList(tahun, 'sub-kegiatan')]);
      if (!semua.dokumen.length) { notify('Belum ada dokumen RAB di tahun ini.', 'info'); return; }
      const wb = await buatWorkbookRekapRab(tahun, subRekapRab(sub, semua.dokumen),
        semua.dokumen.map(d => ({ dokumen: d, baris: semua.baris[String(d.id)] ?? [], kodeSub: d.kode_sub })));
      simpanBerkas(new Blob([await wb.xlsx.writeBuffer()]), `Rekap RAB ${tahun}.xlsx`);
    } catch (e) {
      notify((e as Error).message || 'Rekap RAB gagal disusun.', 'error');
    } finally {
      setMenyusunRekap(false);
    }
  };

  useEffect(() => {
    const ctrl = new AbortController();
    void (async () => {
      try {
        const [sub, dok, babak] = await Promise.all([
          apiList(tahun, 'sub-kegiatan', ctrl.signal),
          apiRabDaftar(tahun, ctrl.signal),
          apiPaguPerubahan(tahun, ctrl.signal).catch(() => ({ aktif: false, dimulai_pada: null })),
        ]);
        if (ctrl.signal.aborted) return;
        setSubRows(sub); setDokumen(dok); setPerubahanAktif(babak.aktif); setDimuat(tahun); setGagal('');
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setGagal((e as Error).message || 'Daftar RAB gagal dimuat.');
      }
    })();
    return () => ctrl.abort();
  }, [tahun, muatKe]);

  const adaPerubahan = perubahanAktif || dokumen.some(d => d.jenis === 'PERUBAHAN');
  const jenis: JenisRab = pilihJenis ?? (perubahanAktif ? 'PERUBAHAN' : 'MURNI');
  const daftar = useMemo(() => susunDaftar(subRows, dokumen, jenis), [subRows, dokumen, jenis]);

  const angka = useMemo(() => {
    let pagu = 0, dirinci = 0, belum = 0, lebih = 0, tanpaRab = 0;
    for (const s of daftar.sub) {
      pagu += s.pagu?.total ?? 0;
      dirinci += s.ringkas.totalRab;
      if (s.pagu) belum += Math.max(0, s.pagu.total - s.ringkas.totalRab);
      if (subMelebihiPagu(s.ringkas)) lebih++;
      if (!s.dokumen.length) tanpaRab++;
    }
    return { pagu, dirinci, belum, lebih, tanpaRab };
  }, [daftar]);

  const tampil = useMemo(() => {
    const kata = cari.toLowerCase().split(/\s+/).filter(Boolean);
    const cocok = (s: SubDaftar) => {
      if (saring === 'yatim') return false;
      if (saring === 'belum' && s.dokumen.length) return false;
      if (saring === 'draf' && !s.dokumen.some(d => d.status === 'DRAFT')) return false;
      if (saring === 'final' && !s.dokumen.some(d => d.status === 'FINAL')) return false;
      if (saring === 'lebih' && !subMelebihiPagu(s.ringkas)) return false;
      if (!kata.length) return true;
      const teks = `${s.program} ${s.kegiatan} ${s.sub_kegiatan} ${s.dokumen.map(d => d.judul).join(' ')}`.toLowerCase();
      return kata.every(k => teks.includes(k));
    };
    const grup = new Map<string, { program: string; kegiatan: string; sub: SubDaftar[] }>();
    for (const s of daftar.sub) {
      if (!cocok(s)) continue;
      const k = kunciSubRab(s.program, s.kegiatan, '');
      const g = grup.get(k) ?? { program: s.program, kegiatan: s.kegiatan, sub: [] };
      g.sub.push(s);
      grup.set(k, g);
    }
    return [...grup.entries()].map(([kunci, g]) => ({ kunci, ...g }));
  }, [daftar, saring, cari]);

  // Pemilih tahun di kepala modul bisa berganti selagi dokumen terbuka; dokumen tahun lain tidak ikut dibawa.
  if (buka && buka.tahun === tahun) {
    const kunci = kunciSubRab(buka.program, buka.kegiatan, buka.sub_kegiatan);
    const paguDokumen = paguSubKegiatan(subRows, buka.jenis === 'MURNI' ? 'murni' : 'berlaku')
      .find(s => kunciSubRab(s.program, s.kegiatan, s.sub_kegiatan) === kunci)?.pagu ?? null;
    return (
      <RabEditor key={buka.id} tahun={tahun} id={buka.id} bolehUbah={bolehUbah} izinFinal={izinFinal} bolehBukaFinal={bolehBukaFinal}
        namaSaya={namaSaya} paguRenaksi={paguDokumen} notify={notify} isiAwal={buka.isiAwal ?? null} baruDibuat={buka.baru}
        onKembali={() => { setBuka(null); setMuatKe(n => n + 1); }}
        onGanti={idBaru => setBuka({ ...buka, id: idBaru })} />
    );
  }

  const bukaDokumen = (d: DokumenRab) => setBuka({ tahun, id: d.id, program: d.program, kegiatan: d.kegiatan, sub_kegiatan: d.sub_kegiatan, jenis: d.jenis });
  // Server menolak RAB Perubahan sebelum babaknya dimulai; tombolnya ikut mati supaya sebabnya terbaca di sini.
  const perubahanTertutup = jenis === 'PERUBAHAN' && !perubahanAktif;

  const hapus = async (d: DokumenRab) => {
    const yakin = await confirmDialog({
      title: 'Hapus dokumen RAB ini?',
      message: `${d.sub_kegiatan} — ${namaDokumen(d)}, ${d.rincian} rincian, total Rp ${tulisRupiah(d.total)}. Dokumen dan seluruh barisnya dihapus dan tidak bisa dikembalikan.`,
      variant: 'danger', confirmLabel: 'Hapus dokumen',
    });
    if (!yakin) return;
    try {
      await apiRabHapus(tahun, d.id, d.version);
      notify('Dokumen RAB dihapus.', 'success');
    } catch (e) {
      notify((e as Error).message || 'Dokumen RAB gagal dihapus.', 'error');
    }
    setMuatKe(n => n + 1);
  };

  /** Dokumen baru berisi salinan dokumen ini. Dari RAB Murni, tujuan bawaannya RAB Perubahan sub kegiatan yang sama. */
  const salin = async (d: DokumenRab) => {
    if (menyalin != null) return;
    setMenyalin(d.id);
    try {
      const isi = await apiRabBaca(tahun, d.id);
      const kunci = kunciSubRab(d.program, d.kegiatan, d.sub_kegiatan);
      const perubahanSub = dokumen.filter(x => x.jenis === 'PERUBAHAN' && kunciSubRab(x.program, x.kegiatan, x.sub_kegiatan) === kunci);
      setRencana({
        subKunci: daftar.sub.some(s => s.kunci === kunci) ? kunci : null, subTetap: false,
        jenis: jenisTujuanSalin(d, perubahanAktif, perubahanSub),
        judul: d.judul, sumber: d.sumber, isi: { baris: isi.baris, nama: `${d.sub_kegiatan} — ${namaDokumen(d)}` },
      });
    } catch (e) {
      notify((e as Error).message || 'Dokumen itu gagal dimuat.', 'error');
    } finally {
      setMenyalin(null);
    }
  };

  const chip = (nilai: Saring, label: string, jumlah?: number) => (
    <button key={nilai} type="button" onClick={() => setSaring(nilai)}
      className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
        saring === nilai ? 'border-[#EF9F27] bg-[#EF9F27]/15 text-[#EF9F27]' : 'border-slate-200 text-slate-600 hover:border-[#EF9F27] hover:text-[#EF9F27]'}`}>
      {label}{jumlah ? ` (${jumlah})` : ''}
    </button>
  );

  const yatimTampil = saring === 'semua' || saring === 'yatim' ? daftar.yatim : [];
  const sedangMuat = dimuat !== tahun && !gagal;

  return (
    <div className="flex-1 overflow-y-auto px-4 py-4 md:px-8">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="text-[16px] font-bold text-slate-800">RAB Sub Kegiatan {tahun}</h2>
        {adaPerubahan && (
          <div className="flex overflow-hidden rounded-lg border border-slate-200">
            {(['MURNI', 'PERUBAHAN'] as const).map(j => (
              <button key={j} type="button" onClick={() => setPilihJenis(j)}
                className={`cursor-pointer px-2.5 py-1 text-[11.5px] font-bold ${jenis === j ? 'bg-[#EF9F27]/15 text-[#EF9F27]' : 'text-slate-500 hover:text-[#EF9F27]'}`}>
                {j === 'MURNI' ? 'Murni' : 'Perubahan'}
              </button>
            ))}
          </div>
        )}
        {!bolehUbah && <span className="text-[12px] text-slate-500">Izin Anda di menu RAB hanya melihat.</span>}
        <div className="ml-auto flex flex-wrap items-center gap-2.5">
          {bolehUbah && (
            <PrimaButton variant="purple" size="sm" menulis iconLeft={<FileUp size={13} />} disabled={perubahanTertutup || daftar.sub.length === 0}
              onClick={() => setRencana({ subKunci: null, subTetap: false, jenis, judul: '', sumber: '', isi: null, bukaImpor: true })}
              data-tooltip={perubahanTertutup ? 'Anggaran perubahan tahun ini belum dimulai' : daftar.sub.length === 0 ? 'Rencana Aksi tahun ini belum punya sub kegiatan' : 'Buat dokumen RAB baru dari berkas Excel, ekspor e-budgeting, atau PDF'} data-tooltip-pos="left">
              Impor berkas
            </PrimaButton>
          )}
          <BukaDiDrive kunci={`renaksi:${tahun}:rab-rekap`} />
          <PrimaButton variant="success" size="sm" iconLeft={<FileSpreadsheet size={13} />} disabled={menyusunRekap || dokumen.length === 0} onClick={() => void unduhRekap()}
            data-tooltip={dokumen.length === 0 ? 'Belum ada dokumen RAB di tahun ini' : 'Rekap semua sub kegiatan + satu lembar per dokumen'} data-tooltip-pos="left">
            {menyusunRekap ? 'Menyusun…' : `Rekap RAB ${tahun}`}
          </PrimaButton>
        </div>
      </div>
      <p className="mb-3 max-w-3xl text-[12.5px] text-slate-500">
        Rincian belanja tiap sub kegiatan: kelompok, uraian, volume, harga satuan. Sub kegiatan dan pagunya diambil dari Rencana Aksi
        {jenis === 'MURNI' ? ' (pagu murni)' : ' (pagu yang berlaku sesudah perubahan)'}; satu sub kegiatan boleh punya beberapa dokumen.
      </p>

      {gagal && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-[#E24B4A]/40 bg-[#E24B4A]/10 p-3 text-[12.5px] text-slate-800">
          <span>{gagal}</span>
          <PrimaButton variant="ghost" size="sm" onClick={() => { setGagal(''); setMuatKe(n => n + 1); }}>Coba lagi</PrimaButton>
        </div>
      )}

      <div className="mb-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <Kartu label="Pagu Renaksi" nilai={tulisRupiah(angka.pagu) || '0'} keterangan={`${daftar.sub.length} sub kegiatan`} />
        <Kartu label="Sudah dirinci di RAB" nilai={tulisRupiah(angka.dirinci) || '0'} keterangan={`${daftar.sub.length - angka.tanpaRab} sub kegiatan punya RAB`} />
        <Kartu label="Belum dirinci" nilai={tulisRupiah(angka.belum) || '0'} keterangan={`${angka.tanpaRab} sub kegiatan belum punya RAB`} />
        <Kartu label="Melebihi pagu" nilai={String(angka.lebih)} keterangan="sub kegiatan" warna={angka.lebih ? 'text-[#E24B4A]' : undefined} />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {chip('semua', 'Semua')}
        {chip('belum', 'Belum punya RAB', angka.tanpaRab)}
        {chip('draf', 'Draf')}
        {chip('final', 'Final')}
        {chip('lebih', 'Melebihi pagu', angka.lebih)}
        {daftar.yatim.length > 0 && chip('yatim', 'Tanpa sub kegiatan', daftar.yatim.length)}
        <label className="relative ml-auto block w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input type="text" aria-label="Cari sub kegiatan atau sub sub kegiatan" placeholder="Cari sub kegiatan atau SSK" value={cari}
            onChange={e => setCari(e.target.value)} className={`${ISIAN} pl-8`} />
        </label>
      </div>

      {sedangMuat && <div className="py-8 text-center text-[13px] text-slate-500">Memuat daftar RAB…</div>}

      {!sedangMuat && tampil.map(g => {
        const tertutup = dilipat.has(g.kunci);
        return (
          <div key={g.kunci} className="mb-3 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <button type="button" aria-expanded={!tertutup}
              onClick={() => setDilipat(prev => { const s = new Set(prev); if (s.has(g.kunci)) s.delete(g.kunci); else s.add(g.kunci); return s; })}
              className="flex w-full cursor-pointer items-start gap-2 bg-slate-50 px-3 py-2 text-left">
              {tertutup ? <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> : <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />}
              <span className="min-w-0">
                <span className="block text-[12.5px] font-bold text-slate-700">{g.program}</span>
                {g.kegiatan && <span className="block text-[12px] text-slate-500">{g.kegiatan}</span>}
              </span>
              <span className="ml-auto shrink-0 text-[11.5px] text-slate-500">{g.sub.length} sub kegiatan</span>
            </button>
            {!tertutup && g.sub.map(s => {
              const r = s.ringkas;
              const lebih = subMelebihiPagu(r);
              // Merah di angka Total hanya bila RINCIANNYA sendiri melewati pagu; pagu dokumen yang kebesaran dijelaskan pitanya.
              const totalLebih = !!s.pagu && r.totalRab > s.pagu.total;
              const persen = s.pagu && s.pagu.total > 0 ? Math.min(100, Math.round((r.totalRab / s.pagu.total) * 100)) : 0;
              const perSumber = tulisPerSumber(s.pagu);
              return (
                <div key={s.kunci} className="border-t border-slate-200 px-3 py-2.5">
                  <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                    <div className="min-w-0 flex-1 basis-64">
                      <div className="text-[13.5px] font-semibold text-slate-800">{s.sub_kegiatan}</div>
                      <div className="mt-0.5 text-[11.5px] text-slate-500">
                        {s.dokumen.length ? `${s.dokumen.length} dokumen RAB` : 'Belum punya RAB'}
                      </div>
                    </div>
                    <div className="w-40 text-right">
                      <div className="text-[10.5px] font-semibold text-slate-500">Pagu Renaksi</div>
                      <div className="text-[12.5px] tabular-nums text-slate-700" style={MONO}>{s.pagu ? tulisRupiah(s.pagu.total) : '—'}</div>
                      {perSumber && <div className="text-[10.5px] text-slate-500">{perSumber}</div>}
                    </div>
                    <div className="w-40 text-right">
                      <div className="text-[10.5px] font-semibold text-slate-500">Total RAB</div>
                      <div className={`text-[12.5px] font-bold tabular-nums ${totalLebih ? 'text-[#E24B4A]' : 'text-slate-800'}`} style={MONO}>{tulisRupiah(r.totalRab) || '0'}</div>
                      {s.pagu && (
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200" role="img" aria-label={`${persen}% pagu sudah dirinci`}>
                          <div className={`h-full ${totalLebih ? 'bg-[#E24B4A]' : 'bg-[#1D9E75]'}`} style={{ width: `${persen}%` }} />
                        </div>
                      )}
                    </div>
                    <PrimaButton variant="purple" size="sm" menulis iconLeft={<Plus size={13} />} disabled={perubahanTertutup}
                      onClick={() => setRencana({ subKunci: s.kunci, subTetap: true, jenis, judul: '', sumber: '', isi: null })}
                      data-tooltip={perubahanTertutup ? 'Anggaran perubahan tahun ini belum dimulai' : undefined} data-tooltip-pos="left">Buat RAB</PrimaButton>
                  </div>
                  {lebih && (
                    <div className="mt-2 flex items-start gap-2 rounded-lg border border-[#E24B4A]/40 bg-[#E24B4A]/10 px-2.5 py-1.5 text-[12px] text-slate-800">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E24B4A]" />
                      <span>
                        {r.lebihTotal > 0 && <>Jumlah dokumennya Rp {tulisRupiah(r.beban)}, lebih Rp {tulisRupiah(r.lebihTotal)} dari pagu Renaksi Rp {tulisRupiah(r.paguRenaksi)}. </>}
                        {r.lebihSumber.map(x => <span key={x.sumber}>Sumber {labelSumber(x.sumber)}: Rp {tulisRupiah(x.beban)} dari pagu Rp {tulisRupiah(x.pagu)}. </span>)}
                        Yang dihitung per dokumen adalah pagu dokumennya, atau totalnya bila sudah lebih besar.
                      </span>
                    </div>
                  )}
                  {s.dokumen.length > 0 && (
                    <div className="mt-2">
                      {s.dokumen.map(d => (
                        <BarisDokumen key={d.id} d={d} bolehUbah={bolehUbah} menyalin={menyalin === d.id} onBuka={() => bukaDokumen(d)} onHapus={() => void hapus(d)} onSalin={() => void salin(d)} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}

      {!sedangMuat && yatimTampil.length > 0 && (
        <div className="mb-3 overflow-hidden rounded-xl border border-[#EF9F27]/40 bg-white">
          <div className="flex items-start gap-2 bg-[#EF9F27]/10 px-3 py-2 text-[12.5px] text-slate-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF9F27]" />
            <span>Dokumen di bawah ini sub kegiatannya tidak ada lagi di Rencana Aksi {tahun}. Isinya utuh, tetapi tidak dibandingkan dengan pagu mana pun.</span>
          </div>
          <div className="px-3 pb-1">
            {yatimTampil.map(d => (
              <div key={d.id}>
                <div className="pt-2 text-[11.5px] text-slate-500">{d.program}{d.kegiatan ? ` › ${d.kegiatan}` : ''} › {d.sub_kegiatan}</div>
                <BarisDokumen d={d} bolehUbah={bolehUbah} menyalin={menyalin === d.id} onBuka={() => bukaDokumen(d)} onHapus={() => void hapus(d)} onSalin={() => void salin(d)} />
              </div>
            ))}
          </div>
        </div>
      )}

      {!sedangMuat && !gagal && tampil.length === 0 && yatimTampil.length === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center text-[13px] text-slate-500">
          {daftar.sub.length === 0
            ? `Rencana Aksi ${tahun} belum punya sub kegiatan. Isi dulu lewat Data Entry Sub Kegiatan, lalu RAB-nya bisa disusun di sini.`
            : 'Tidak ada sub kegiatan yang cocok dengan saringan ini.'}
        </div>
      )}

      {rencana && (
        <ModalBuat tahun={tahun} awal={rencana} subRows={subRows} dokumen={dokumen} perubahanAktif={perubahanAktif} notify={notify}
          onTutup={() => setRencana(null)}
          onJadi={(id, sub, jenisBaru, isi) => {
            setRencana(null);
            if (jenisBaru !== jenis) setPilihJenis(jenisBaru);
            setBuka({ tahun, id, program: sub.program, kegiatan: sub.kegiatan, sub_kegiatan: sub.sub_kegiatan, jenis: jenisBaru, baru: true, isiAwal: isi });
            // Dengan isi awal, kabarnya datang dari editor sesudah isinya benar-benar terpasang di layar.
            if (!isi) notify('Dokumen RAB dibuat. Isi rinciannya, lalu Simpan.', 'success');
          }} />
      )}
    </div>
  );
}
