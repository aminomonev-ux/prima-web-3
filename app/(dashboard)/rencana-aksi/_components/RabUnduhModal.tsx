'use client';
// app/(dashboard)/rencana-aksi/_components/RabUnduhModal.tsx — pilihan unduhan satu dokumen RAB (konsep §8, §20).
// Yang diunduh ISI TERSIMPAN dokumen itu; penyusunnya `lib/renaksi/rab-ekspor.ts`, sama dengan salinan Drive (L78).
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, FileSpreadsheet, FileText } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import SoftSelect from '@/components/ui/SoftSelect';
import type { BarisRab, TampilanRab } from '@/lib/renaksi/rab';
import { KERTAS_RAB, kolomBerisi, namaBerkasRab, type DokCetakRab, type KertasRab, type OpsiCetakRab, type PejabatCetak } from '@/lib/renaksi/rab-cetak';
import { buatPdfRab, buatWorkbookRab } from '@/lib/renaksi/rab-ekspor';
import { apiRabDirektur } from '../_lib/api';

export function simpanBerkas(blob: Blob, nama: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nama; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 200);
}

type Ttd = { keadaan: 'mati' } | { keadaan: 'memuat' } | { keadaan: 'ada'; direktur: PejabatCetak } | { keadaan: 'kosong' } | { keadaan: 'gagal'; pesan: string };

export default function RabUnduhModal({ dokumen, baris, kodeSub, tampilanAwal, tingkatTerdalam, onTutup, notify }: {
  dokumen: DokCetakRab;
  baris: readonly BarisRab[];
  kodeSub: string | null;
  tampilanAwal: TampilanRab;
  tingkatTerdalam: number;
  onTutup: () => void;
  notify: (pesan: string, jenis?: 'success' | 'error' | 'info' | 'warning') => void;
}) {
  const ada = kolomBerisi(baris);
  const [tampilan, setTampilan] = useState<TampilanRab>(tingkatTerdalam > 1 ? tampilanAwal : 'lengkap');
  const [kolom, setKolom] = useState({ koefisien: true, rekening: true, keterangan: true });
  const [kertas, setKertas] = useState<KertasRab>('A4');
  const [ttd, setTtd] = useState<Ttd>({ keadaan: 'mati' });
  const [sibuk, setSibuk] = useState<'' | 'xlsx' | 'pdf'>('');

  const ubahTtd = async (nyala: boolean) => {
    if (!nyala) { setTtd({ keadaan: 'mati' }); return; }
    setTtd({ keadaan: 'memuat' });
    try {
      const direktur = await apiRabDirektur(dokumen.tahun);
      setTtd(direktur ? { keadaan: 'ada', direktur } : { keadaan: 'kosong' });
    } catch (e) {
      setTtd({ keadaan: 'gagal', pesan: (e as Error).message || 'Data Direktur gagal dimuat.' });
    }
  };

  const unduh = async (jenis: 'xlsx' | 'pdf') => {
    if (sibuk) return;
    const opsi: OpsiCetakRab = { tampilan, ...kolom, kertas, direktur: ttd.keadaan === 'ada' ? ttd.direktur : null };
    const nama = namaBerkasRab(dokumen, kodeSub);
    setSibuk(jenis);
    try {
      if (jenis === 'xlsx') {
        const buf = await (await buatWorkbookRab(dokumen, baris, opsi, kodeSub)).xlsx.writeBuffer();
        simpanBerkas(new Blob([buf]), `${nama}.xlsx`);
      } else {
        (await buatPdfRab(dokumen, baris, opsi, kodeSub)).save(`${nama}.pdf`);
      }
      onTutup();
    } catch (e) {
      notify((e as Error).message || 'Berkas gagal dibuat.', 'error');
    } finally {
      setSibuk('');
    }
  };

  const centang = (kunci: keyof typeof kolom, label: string) => ada[kunci] && (
    <label key={kunci} className="flex cursor-pointer items-center gap-1.5 text-[12.5px] text-slate-700">
      <input type="checkbox" checked={kolom[kunci]} onChange={e => setKolom(k => ({ ...k, [kunci]: e.target.checked }))} />
      {label}
    </label>
  );
  const adaKolomPilihan = ada.koefisien || ada.rekening || ada.keterangan;

  const wadah = typeof document === 'undefined' ? null : document.querySelector('.ra-scope') ?? document.body;
  if (!wadah) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#0f172a]/70" onClick={sibuk ? undefined : onTutup} />
      <div className="relative flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl" role="dialog" aria-label="Unduh dokumen RAB">
        <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[#1D9E75] to-[#378ADD]" />
        <div className="flex-1 space-y-3.5 overflow-y-auto p-5">
          <div>
            <h3 className="text-base font-bold text-slate-800">Unduh dokumen RAB</h3>
            <p className="mt-1 text-[12.5px] text-slate-500">
              Berisi yang sudah tersimpan. Berkas Excel-nya membawa rumus; Excel maupun PDF-nya bisa dimasukkan lagi lewat Impor berkas.
            </p>
          </div>

          {tingkatTerdalam > 1 && (
            <div className="ra-cascade-cell">
              <span className="text-[11.5px] font-semibold text-slate-500">Tingkat yang dicetak</span>
              <SoftSelect<string> value={String(tampilan)} onChange={v => setTampilan(v === 'lengkap' || v === 'terdekat' ? v : Number(v))}
                options={[
                  { value: 'lengkap', label: 'Lengkap (semua tingkat)' },
                  { value: 'terdekat', label: 'Ringkas: kelompok terdekat' },
                  ...Array.from({ length: tingkatTerdalam - 1 }, (_, n) => ({ value: String(n + 1), label: `Ringkas: tingkat ${n + 1}` })),
                ]} />
            </div>
          )}

          {adaKolomPilihan && (
            <div>
              <div className="mb-1 text-[11.5px] font-semibold text-slate-500">Kolom tambahan</div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {centang('koefisien', 'Koefisien')}
                {centang('rekening', 'Rekening belanja')}
                {centang('keterangan', 'Keterangan')}
              </div>
            </div>
          )}

          <div>
            <div className="mb-1 text-[11.5px] font-semibold text-slate-500">Kertas</div>
            <div className="flex overflow-hidden rounded-lg border border-slate-200">
              {(Object.keys(KERTAS_RAB) as KertasRab[]).map(k => (
                <button key={k} type="button" onClick={() => setKertas(k)} aria-pressed={kertas === k}
                  className={`flex-1 cursor-pointer px-3 py-1.5 text-[12px] font-bold ${kertas === k ? 'bg-[#EF9F27]/15 text-[#EF9F27]' : 'text-slate-500 hover:text-[#EF9F27]'}`}>
                  {KERTAS_RAB[k].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="flex cursor-pointer items-center gap-1.5 text-[12.5px] text-slate-700">
              <input type="checkbox" checked={ttd.keadaan !== 'mati'} disabled={ttd.keadaan === 'memuat'} onChange={e => void ubahTtd(e.target.checked)} />
              Tanda tangan Direktur
            </label>
            {ttd.keadaan === 'memuat' && <div className="mt-1 text-[12px] text-slate-500">Memuat data Direktur…</div>}
            {ttd.keadaan === 'ada' && (
              <div className="mt-1 text-[12px] text-slate-600">{ttd.direktur.nama}{ttd.direktur.nip ? ` · NIP ${ttd.direktur.nip}` : ''}, dari Master Pejabat Perjanjian Kinerja {dokumen.tahun}.</div>
            )}
            {(ttd.keadaan === 'kosong' || ttd.keadaan === 'gagal') && (
              <div className="mt-1.5 flex items-start gap-2 rounded-xl border border-[#EF9F27]/40 bg-[#EF9F27]/10 p-2.5 text-[12px] text-slate-800">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EF9F27]" />
                <span>{ttd.keadaan === 'kosong'
                  ? `Direktur ${dokumen.tahun} belum diisi di Master Pejabat Perjanjian Kinerja, jadi tanda tangan tidak dicetak.`
                  : `${ttd.pesan} Tanda tangan tidak dicetak.`}</span>
              </div>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 px-5 py-3">
          <PrimaButton variant="ghost" size="sm" disabled={!!sibuk} onClick={onTutup}>Batal</PrimaButton>
          <PrimaButton variant="ghost" size="sm" iconLeft={<FileText size={13} />} disabled={!!sibuk || ttd.keadaan === 'memuat'} onClick={() => void unduh('pdf')}>
            {sibuk === 'pdf' ? 'Menyusun…' : 'Unduh PDF'}
          </PrimaButton>
          <PrimaButton variant="success" size="sm" iconLeft={<FileSpreadsheet size={13} />} disabled={!!sibuk || ttd.keadaan === 'memuat'} onClick={() => void unduh('xlsx')}>
            {sibuk === 'xlsx' ? 'Menyusun…' : 'Unduh Excel'}
          </PrimaButton>
        </div>
      </div>
    </div>,
    wadah,
  );
}
