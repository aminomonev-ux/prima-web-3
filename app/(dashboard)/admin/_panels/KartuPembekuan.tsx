'use client';
// app/(dashboard)/admin/_panels/KartuPembekuan.tsx — "Hentikan penyimpanan sementara" di tab Pemeliharaan (Pusat Kendali
// Tahap 8, §7.1). Pesan + alasan + jeda + lama → semua tab menghitung mundur, lalu sakelar seluruh aplikasi jadi HANYA
// BACA sampai tenggat dan kembali sendiri. Membuka lebih awal = satu SA + alasan (keputusan #4), tercatat.
import { useEffect, useState } from 'react';
import { PauseCircle, PlayCircle } from 'lucide-react';
import { toast } from 'sonner';
import PrimaButton from '@/components/ui/PrimaButton';
import { confirmDialog, promptDialog } from '@/components/ui/ConfirmDialog';
import { fetchJson } from '@/lib/shared/api';
import { formatSisa, jamDari, kapanDari, tambahMenit } from '@/lib/security/jadwal-keluar';
import {
  JEDA_BEKU_BAWAAN_MENIT, LAMA_BEKU_BAWAAN_JAM, MIN_ALASAN_BEKU, PESAN_ALASAN_BEKU, PESAN_BEKU_BAWAAN,
  PILIHAN_JEDA_BEKU_MENIT, PILIHAN_LAMA_BEKU_JAM, alasanBekuSah, labelLamaBeku, type RingkasBeku,
} from '@/lib/security/pembekuan';

const LABEL_SELESAI: Record<string, string> = {
  TENGGAT: 'kembali normal sendiri saat tenggat',
  DIBUKA: 'dibuka lebih awal',
  DIBATALKAN: 'dibatalkan sebelum mulai',
  DILEWATI: 'tidak diberlakukan: sakelar seluruh aplikasi sedang PEMELIHARAAN',
  DIUBAH: 'sakelar seluruh aplikasi sudah diubah di tab Sakelar, jadi dibiarkan',
  TERLEWAT: 'tidak pernah berlaku: server tidak berjalan sepanjang jendelanya',
};

export function KartuPembekuan({ beku, sekarang, dimuatPada, alasanAwal, muat }: {
  beku: RingkasBeku | null;
  /** Jam MySQL saat panel dimuat + jam peramban saat itu — dasar perkiraan jam di dialog Kirim. */
  sekarang: string;
  dimuatPada: number;
  alasanAwal?: string;
  muat: () => Promise<void> | void;
}) {
  const [pesan, setPesan] = useState(PESAN_BEKU_BAWAAN);
  const [alasan, setAlasan] = useState(alasanAwal ?? '');
  const [menit, setMenit] = useState<number>(JEDA_BEKU_BAWAAN_MENIT);
  const [lama, setLama] = useState<number>(LAMA_BEKU_BAWAAN_JAM);
  const [sibuk, setSibuk] = useState(false);
  const [sisa, setSisa] = useState(beku?.sisa_detik ?? 0);

  const tahap = beku?.tahap ?? null;
  const berjalan = tahap === 'MENUNGGU' || tahap === 'BERLAKU';
  const tujuanMs = dimuatPada + (beku?.sisa_detik ?? 0) * 1000;

  useEffect(() => {
    if (!berjalan) return;
    const hitung = () => Math.max(0, Math.ceil((tujuanMs - Date.now()) / 1000));
    const awal = setTimeout(() => setSisa(hitung()), 0);
    const detak = setInterval(() => {
      const s = hitung();
      setSisa(s);
      if (s <= 0) { clearInterval(detak); setTimeout(() => { void muat(); }, 1500); }
    }, 1000);
    return () => { clearTimeout(awal); clearInterval(detak); };
  }, [berjalan, tujuanMs, muat]);

  async function kirimAksi(body: Record<string, unknown>, berhasil: string) {
    setSibuk(true);
    try {
      const r = await fetchJson('/api/admin/pemeliharaan', { method: 'POST', body: JSON.stringify(body) });
      if (!r.ok) { toast.error(r.message); return; }
      toast.success(berhasil);
      await muat();
    } finally { setSibuk(false); }
  }

  async function kirim() {
    const kini = sekarang ? tambahMenit(sekarang, (Date.now() - dimuatPada) / 60_000) : '';
    const mulai = kini ? tambahMenit(kini, menit) : '';
    const sampai = kini ? tambahMenit(kini, menit + lama * 60) : '';
    const ok = await confirmDialog({
      title: 'Hentikan penyimpanan sementara?',
      message: `Semua tab PRIMA menampilkan hitung mundur ${menit} menit${mulai ? ` (sekitar pukul ${jamDari(mulai)})` : ''}. `
        + `Sesudahnya sakelar seluruh aplikasi menjadi HANYA BACA: membuka, mencetak, dan mengunduh tetap jalan, menyimpan ditolak. `
        + `Kembali normal sendiri ${sampai && kini ? kapanDari(sampai, kini) : `sesudah ${labelLamaBeku(lama)}`}.`
        + `\n\nPenghentian ini tidak berlaku untuk akun SUPER_ADMIN. Tugas terjadwal tetap berjalan.`,
      confirmLabel: 'Hentikan penyimpanan',
      variant: 'danger',
    });
    if (!ok) return;
    await kirimAksi({ aksi: 'bekukan', pesan: pesan.trim(), alasan: alasan.trim(), menit, lama_jam: lama },
      `Penyimpanan dihentikan dalam ${menit} menit.`);
  }

  async function buka() {
    const menunggu = tahap === 'MENUNGGU';
    const isi = await promptDialog({
      title: menunggu ? 'Batalkan penghentian penyimpanan?' : 'Buka penyimpanan sekarang?',
      message: menunggu
        ? 'Hitung mundur di semua tab berhenti (paling lambat 30 detik) dan penyimpanan tidak dihentikan.'
        : 'Sakelar seluruh aplikasi dikembalikan ke keadaan sebelum penghentian, kecuali sudah diubah di tab Sakelar.',
      label: 'Alasan (tercatat di Jejak Audit)',
      minLength: MIN_ALASAN_BEKU,
      maxLength: 500,
      confirmLabel: menunggu ? 'Batalkan penghentian' : 'Buka penyimpanan',
      cancelLabel: 'Kembali',
    });
    if (isi === null) return;
    await kirimAksi({ aksi: 'buka_beku', alasan: isi.trim() }, menunggu ? 'Penghentian dibatalkan.' : 'Penyimpanan dibuka kembali.');
  }

  const alasanOk = alasanBekuSah(alasan);

  return (
    <div className="ap-card" style={{ marginBottom: 20 }}>
      <div className="ap-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <PauseCircle size={14} /> HENTIKAN PENYIMPANAN SEMENTARA
      </div>

      {beku && berjalan && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
            <span className={`ap-badge ${tahap === 'MENUNGGU' ? 'badge-yellow' : 'badge-cyan'}`}>
              {tahap === 'MENUNGGU' ? 'HITUNG MUNDUR' : 'PENYIMPANAN DIHENTIKAN'}
            </span>
            <span style={{ fontSize: 12, color: 'var(--ap-dim)' }}>
              Dikirim {beku.oleh} pukul {jamDari(beku.dikirim)} · mulai pukul {jamDari(beku.batas)} · kembali normal {kapanDari(beku.sampai, beku.sekarang)}
            </span>
          </div>
          <div style={{ fontSize: 11, letterSpacing: 1, color: 'var(--ap-dim)' }}>{tahap === 'MENUNGGU' ? 'DIHENTIKAN DALAM' : 'KEMBALI NORMAL DALAM'}</div>
          <div style={{ fontSize: 34, fontWeight: 700, fontFamily: "'JetBrains Mono', monospace", color: 'var(--ap-fg)', marginBottom: 8 }}>{formatSisa(sisa)}</div>
          <div style={{ fontSize: 12.5, color: 'var(--ap-fg2)', whiteSpace: 'pre-line', marginBottom: 6 }}>{beku.pesan}</div>
          <div style={{ fontSize: 12, color: 'var(--ap-dim)', marginBottom: 14 }}>Alasan: {beku.alasan}</div>
          <PrimaButton variant={tahap === 'MENUNGGU' ? 'ghost' : 'success'} size="sm" disabled={sibuk}
            iconLeft={tahap === 'MENUNGGU' ? undefined : <PlayCircle size={12} />} onClick={() => void buka()}>
            {tahap === 'MENUNGGU' ? 'Batalkan' : 'Buka penyimpanan sekarang'}
          </PrimaButton>
        </>
      )}

      {!berjalan && (
        <>
          {beku && tahap === 'SELESAI' && (
            <div style={{ fontSize: 12, color: 'var(--ap-dim)', marginBottom: 12 }}>
              Terakhir: dikirim {beku.oleh} {kapanDari(beku.dikirim, beku.sekarang)},{' '}
              {LABEL_SELESAI[beku.selesai_cara] ?? 'selesai'}
              {beku.dibuka_oleh ? ` oleh ${beku.dibuka_oleh}` : ''}
              {beku.selesai_pada ? ` (${kapanDari(beku.selesai_pada, beku.sekarang)})` : ''}.
            </div>
          )}
          <textarea className="ap-input" rows={3} value={pesan} maxLength={500} onChange={(e) => setPesan(e.target.value)}
            aria-label="Pesan penghentian penyimpanan" style={{ resize: 'vertical', marginBottom: 6 }} />
          <div style={{ fontSize: 10, color: 'var(--ap-dim)', marginBottom: 10 }}>Pesan ini tampil di semua tab · {pesan.length}/500 karakter</div>
          <input className="ap-input" value={alasan} maxLength={500} onChange={(e) => setAlasan(e.target.value)}
            placeholder="Alasan (hanya di Jejak Audit), mis. dugaan #12 unduhan beruntun" aria-label="Alasan penghentian"
            style={{ marginBottom: 6 }} />
          {!alasanOk && alasan.trim() !== '' && (
            <div style={{ fontSize: 12, color: 'var(--ap-bad-fg)', marginBottom: 6 }}>{PESAN_ALASAN_BEKU}</div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, margin: '8px 0 12px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--ap-fg2)' }}>
              Mulai dalam
              <select className="ap-select" value={menit} onChange={(e) => setMenit(Number(e.target.value))}>
                {PILIHAN_JEDA_BEKU_MENIT.map((m) => <option key={m} value={m}>{m} menit</option>)}
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--ap-fg2)' }}>
              kembali normal sendiri sesudah
              <select className="ap-select" value={lama} onChange={(e) => setLama(Number(e.target.value))} aria-label="Lama penghentian">
                {PILIHAN_LAMA_BEKU_JAM.map((h) => <option key={h} value={h}>{labelLamaBeku(h)}</option>)}
              </select>
            </label>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
            <PrimaButton variant="warning" size="sm" iconLeft={<PauseCircle size={12} />} onClick={() => void kirim()}
              disabled={sibuk || !pesan.trim() || !alasanOk}
              data-tooltip={alasanOk ? undefined : PESAN_ALASAN_BEKU}>
              Hentikan penyimpanan
            </PrimaButton>
          </div>
        </>
      )}

      <div style={{ fontSize: 11.5, lineHeight: 1.6, color: 'var(--ap-dim)', marginTop: 14 }}>
        Selama berlaku, sakelar seluruh aplikasi berstatus HANYA BACA: semua simpanan ditolak, membuka, mencetak, dan mengunduh
        tetap jalan, dan orang tidak dikeluarkan. Penghentian ini tidak berlaku untuk akun SUPER_ADMIN. Kalau sakelar diubah di
        tab Sakelar selama berlaku, tenggat tidak menimpanya.
      </div>
    </div>
  );
}
