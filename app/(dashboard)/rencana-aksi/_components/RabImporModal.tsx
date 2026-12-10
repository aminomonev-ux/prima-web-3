'use client';
// app/(dashboard)/rencana-aksi/_components/RabImporModal.tsx — impor berkas ke editor RAB (konsep §16.5).
// Dua langkah: pilih berkas → pratinjau → "Masukkan ke form". Modal ini BERHENTI DI FORM (L78): ia memulangkan baris
// lewat `onMasuk` dan tidak pernah memanggil simpan. Dipakai editor (isi layar diganti) dan form Buat RAB di daftar
// (isi awal dokumen baru, konsep §23) — di sana sub kegiatannya bisa belum dipilih.
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, FileUp } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import { confirmDialog } from '@/components/ui/ConfirmDialog';
import { tulisRupiah, type BarisRab } from '@/lib/renaksi/rab';
import { cocokSubKegiatan, type KopBerkas } from '@/lib/renaksi/rab-impor';
import { apiRabImpor, type HasilImporRab } from '../_lib/api';

const MONO = { fontFamily: '"JetBrains Mono", ui-monospace, monospace' } as const;
const NAMA_JENIS: Record<HasilImporRab['jenis'], string> = { xlsx: 'Excel', html: 'Tabel HTML (ekspor e-budgeting)', pdf: 'PDF' };

export default function RabImporModal({ subKegiatan, barisDiLayar, paguKosong, labelMasuk = 'Masukkan ke form', onTutup, onMasuk }: {
  /** Sub kegiatan tujuan; null = belum dipilih (Impor berkas dari daftar) — kop berkasnya yang dipakai mencarinya. */
  subKegiatan: string | null;
  /** Baris berisi yang sekarang ada di layar — akan diganti. */
  barisDiLayar: number;
  paguKosong: boolean;
  labelMasuk?: string;
  onTutup: () => void;
  onMasuk: (baris: BarisRab[], pagu: number | null, nama: string, kop: KopBerkas | null) => void;
}) {
  const pilih = useRef<HTMLInputElement | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const [hasil, setHasil] = useState<HasilImporRab | null>(null);
  const [isiPagu, setIsiPagu] = useState(paguKosong);
  const [tetapBeda, setTetapBeda] = useState(false);

  const baca = async (file: File | undefined) => {
    if (!file || sibuk) return;
    setSibuk(true); setGalat(''); setHasil(null); setTetapBeda(false);
    try {
      setHasil(await apiRabImpor(file));
    } catch (e) {
      setGalat((e as Error).message || 'Berkas tidak bisa dibaca.');
    } finally {
      setSibuk(false);
      if (pilih.current) pilih.current.value = '';
    }
  };

  const cocok = hasil && subKegiatan != null ? cocokSubKegiatan(hasil.kop, subKegiatan) : 'tak-terbaca';
  const selisih = hasil && hasil.totalBerkas != null ? hasil.totalBerkas - hasil.totalBaca : 0;
  const perTingkat = new Map<number, number>();
  for (const b of hasil?.baris ?? []) if (b.tipe === 'KELOMPOK') perTingkat.set(b.tingkat, (perTingkat.get(b.tingkat) ?? 0) + 1);

  const masukkan = async () => {
    if (!hasil) return;
    if (barisDiLayar > 0 && !(await confirmDialog({
      title: 'Ganti isi di layar dengan isi berkas?',
      message: `${barisDiLayar} baris yang sekarang ada di layar akan diganti ${hasil.baris.length} baris dari berkas. Belum ada yang disimpan sampai Anda menekan Simpan.`,
      variant: 'warning', confirmLabel: 'Ganti isi layar',
    }))) return;
    onMasuk(hasil.baris, isiPagu ? hasil.totalBerkas ?? hasil.totalBaca : null, hasil.nama, hasil.kop);
  };

  const wadah = typeof document === 'undefined' ? null : document.querySelector('.ra-scope') ?? document.body;
  if (!wadah) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#0f172a]/70" onClick={sibuk ? undefined : onTutup} />
      <div className="relative flex max-h-full w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl" role="dialog" aria-label="Impor berkas RAB">
        <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[#7C5CFC] to-[#378ADD]" />
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          <div>
            <h3 className="text-base font-bold text-slate-800">Impor berkas RAB</h3>
            <p className="mt-1 text-[12.5px] text-slate-500">
              Yang bisa dibaca: Excel (.xlsx), ekspor e-budgeting (.xls), dan PDF yang teksnya bisa dipilih (bukan hasil pindai),
              termasuk PDF unduhan RAB dari PRIMA. Isi berkas hanya masuk ke layar; yang menyimpan tetap tombol Simpan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <input ref={pilih} type="file" className="hidden" aria-label="Pilih berkas RAB" accept=".xlsx,.xls,.pdf,.html,.htm"
              onChange={e => void baca(e.target.files?.[0])} />
            <PrimaButton variant="purple" size="sm" iconLeft={<FileUp size={13} />} disabled={sibuk} onClick={() => pilih.current?.click()}>
              {sibuk ? 'Membaca…' : hasil ? 'Pilih berkas lain' : 'Pilih berkas'}
            </PrimaButton>
            {hasil && <span className="min-w-0 truncate text-[12px] text-slate-600">{hasil.nama} · {NAMA_JENIS[hasil.jenis]}</span>}
          </div>

          {galat && (
            <div className="flex items-start gap-2 rounded-xl border border-[#E24B4A]/40 bg-[#E24B4A]/10 p-3 text-[12.5px] text-slate-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#E24B4A]" /><span>{galat}</span>
            </div>
          )}

          {hasil && (
            <>
              <div className={`flex items-start gap-2 rounded-xl border p-3 text-[12.5px] text-slate-800 ${
                cocok === 'sama' ? 'border-[#1D9E75]/40 bg-[#1D9E75]/10' : cocok === 'beda' ? 'border-[#E24B4A]/40 bg-[#E24B4A]/10' : 'border-[#EF9F27]/40 bg-[#EF9F27]/10'}`}>
                {cocok === 'sama' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1D9E75]" /> : <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${cocok === 'beda' ? 'text-[#E24B4A]' : 'text-[#EF9F27]'}`} />}
                <span className="min-w-0">
                  {cocok === 'sama' && <>Sub kegiatan di berkas sama dengan dokumen ini.</>}
                  {cocok === 'beda' && <>Sub kegiatan di berkas <strong>berbeda</strong> dari dokumen ini. Di berkas: “{hasil.kop?.sub_kegiatan}”. Dokumen ini: “{subKegiatan}”.</>}
                  {cocok === 'tak-terbaca' && subKegiatan != null && <>Berkas ini tidak menyebut sub kegiatannya, jadi tidak bisa dicocokkan dengan dokumen ini. Pastikan sendiri berkasnya benar.</>}
                  {subKegiatan == null && (hasil.kop?.sub_kegiatan
                    ? <>Di berkas tertulis sub kegiatan “{hasil.kop.sub_kegiatan}”. Sub kegiatan tujuannya dipilih di langkah berikutnya.</>
                    : <>Berkas ini tidak menyebut sub kegiatannya. Sub kegiatan tujuannya dipilih di langkah berikutnya.</>)}
                </span>
              </div>
              {cocok === 'beda' && (
                <label className="flex cursor-pointer items-start gap-2 text-[12.5px] text-slate-700">
                  <input type="checkbox" className="mt-0.5" checked={tetapBeda} onChange={e => setTetapBeda(e.target.checked)} />
                  Tetap masukkan ke dokumen ini. Dokumennya tidak dipindah ke sub kegiatan lain.
                </label>
              )}

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 px-3 py-2">
                  <div className="text-[11px] font-semibold text-slate-500">Rincian</div>
                  <div className="text-[15px] font-bold tabular-nums text-slate-800" style={MONO}>{hasil.rincian}</div>
                </div>
                <div className="rounded-xl border border-slate-200 px-3 py-2">
                  <div className="text-[11px] font-semibold text-slate-500">Kelompok</div>
                  <div className="text-[15px] font-bold tabular-nums text-slate-800" style={MONO}>{hasil.baris.length - hasil.rincian}</div>
                  {perTingkat.size > 1 && <div className="text-[11px] text-slate-500">{perTingkat.size} tingkat</div>}
                </div>
                <div className="col-span-2 rounded-xl border border-slate-200 px-3 py-2 sm:col-span-1">
                  <div className="text-[11px] font-semibold text-slate-500">Total hasil baca</div>
                  <div className={`text-[15px] font-bold tabular-nums ${selisih ? 'text-[#E24B4A]' : 'text-slate-800'}`} style={MONO}>{tulisRupiah(hasil.totalBaca) || '0'}</div>
                  <div className="text-[11px] text-slate-500">
                    {hasil.totalBerkas == null ? 'berkas tanpa baris total' : selisih ? `di berkas ${tulisRupiah(hasil.totalBerkas)}` : 'sama dengan total di berkas'}
                  </div>
                </div>
              </div>

              {hasil.peringatan.length > 0 && (
                <div className="rounded-xl border border-[#EF9F27]/40 bg-[#EF9F27]/10 p-3 text-[12.5px] text-slate-800">
                  <div className="mb-1 font-semibold">Yang perlu dilihat sebelum dimasukkan</div>
                  <ul className="list-disc space-y-0.5 pl-4">{hasil.peringatan.map(p => <li key={p}>{p}</li>)}</ul>
                </div>
              )}

              <label className="flex cursor-pointer items-start gap-2 text-[12.5px] text-slate-700">
                <input type="checkbox" className="mt-0.5" checked={isiPagu} onChange={e => setIsiPagu(e.target.checked)} />
                <span>Isi pagu dokumen dengan total berkas (Rp {tulisRupiah(hasil.totalBerkas ?? hasil.totalBaca) || '0'}).</span>
              </label>
            </>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 px-5 py-3">
          <PrimaButton variant="ghost" size="sm" disabled={sibuk} onClick={onTutup}>Batal</PrimaButton>
          <PrimaButton variant="primary" size="sm" disabled={!hasil || sibuk || (cocok === 'beda' && !tetapBeda)} onClick={() => void masukkan()}
            data-tooltip={!hasil ? 'Pilih berkas dulu' : cocok === 'beda' && !tetapBeda ? 'Sub kegiatannya berbeda — centang dulu bila memang sengaja' : undefined}>
            {labelMasuk}
          </PrimaButton>
        </div>
      </div>
    </div>,
    wadah,
  );
}
