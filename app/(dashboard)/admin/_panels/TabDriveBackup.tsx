'use client';
// app/(dashboard)/admin/_panels/TabDriveBackup.tsx — "Drive & Backup" (SUPER_ADMIN).
// Folder induk, tombol UJI, kesehatan per tujuan, 10 backup terakhir.
// Konsep: docs/konsep/sistem/CONCEPT-drive-terpusat.md §8, §10, §18.
import { BATAS_TAHAN_BBA_HARI, LABEL_KEADAAN_BBA, type KeadaanBbaDrive } from '@/lib/admin/laporan-bba-drive';
import type { StatusLaporanBba } from '@/lib/admin/laporan-bba-drive-data';
import { useCallback, useEffect, useState } from 'react';
import { HardDrive, PlayCircle, Save } from 'lucide-react';
import { toast } from 'sonner';
import PrimaButton from '@/components/ui/PrimaButton';
import { confirmDialog } from '@/components/ui/ConfirmDialog';
import { fetchJson } from '@/lib/shared/api';
import { LABEL_TUJUAN, SARAN_KODE, bacaIdFolder, putusanInduk, sisaTakTerbaca, ukuranBerkas, type KodeUji } from '@/lib/services/drive-status';
import type { HasilUji, RingkasSalinan, StatusDrive } from '@/lib/services/drive-uji';
import type { StatusArsip } from '@/lib/data/arsip-folder';
import type { HasilKirimLaporan, StatusModulLaporan } from '@/lib/data/laporan-drive';
import { ISI_MODUL_LAPORAN, ringkasKirimLaporan, type ModulLaporan } from '@/lib/shared/laporan-drive';

type StatusLaporanModul = { diatur: boolean; modul: StatusModulLaporan[] };

const potongId = (id: string) => (id.length > 14 ? `${id.slice(0, 6)}…${id.slice(-5)}` : id);
const tautanFolder = (id: string) => `https://drive.google.com/drive/folders/${encodeURIComponent(id)}`;

function Banner({ warna, children }: { warna: 'merah' | 'kuning' | 'info'; children: React.ReactNode }) {
  const v = warna === 'merah' ? 'bad' : warna === 'kuning' ? 'warn' : 'info';
  return (
    <div style={{
      border: `1px solid var(--ap-${v}-line)`, background: `var(--ap-${v}-bg)`, color: 'var(--ap-fg)',
      borderRadius: 10, padding: '10px 14px', fontSize: 12.5, lineHeight: 1.55, marginBottom: 14,
    }}>{children}</div>
  );
}

/** Folder yang dibagikan "siapa saja yang memiliki link" (konsep laporan modul §8) — dari Uji terakhir. */
function HasilBerbagi({ b }: { b: NonNullable<HasilUji['berbagi']> }) {
  const induk = putusanInduk(b.indukDisimpulkan);
  const sisa = sisaTakTerbaca(b);
  return (
    <div style={{ marginTop: 12 }}>
      {b.publik.length > 0 ? (
        <Banner warna="merah">
          <b>{b.publik.length} folder dibagikan &quot;Siapa saja yang memiliki link&quot;.</b> Berkas di Drive tidak mengikuti hak akses PRIMA. Siapa pun yang memegang tautannya bisa membuka isinya. Buka foldernya di Drive → Bagikan → ubah &quot;Akses umum&quot; jadi
          <b> Dibatasi</b>, lalu bagikan ke akun Google tertentu saja.
          {induk === 'publik' && (b.indukDisimpulkan?.anak ?? 0) >= 2 && <> Semua subfolder melaporkannya, jadi kemungkinan <b>folder induknya</b> yang dibuka. Tutup di folder induk.</>}
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            {b.publik.map((f) => (
              <li key={f.folderId}><a href={tautanFolder(f.folderId)} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>{f.nama}</a></li>
            ))}
          </ul>
        </Banner>
      ) : (
        <div style={{ fontSize: 12, color: 'var(--ap-fg2)' }}>
          <span className="ap-badge badge-green" style={{ marginRight: 6 }}>BERBAGI AMAN</span>
          {b.diperiksa - b.takTerbaca} folder diperiksa, tidak ada yang dibagikan &quot;siapa saja yang memiliki link&quot;.
        </div>
      )}
      {induk === 'tertutup' && (
        <div style={{ fontSize: 11.5, color: 'var(--ap-dim)', marginTop: 4 }}>
          Folder induk tidak bisa dibaca langsung oleh akun PRIMA. Izin folder menurun ke isinya, dan {b.indukDisimpulkan!.anak - b.indukDisimpulkan!.publik} subfoldernya tidak melaporkan &quot;siapa saja yang memiliki link&quot;, jadi folder induk juga tertutup.
        </div>
      )}
      {sisa > 0 && (
        <div style={{ fontSize: 11.5, color: 'var(--ap-dim)', marginTop: 4 }}>
          {sisa} folder tidak bisa diperiksa izin berbaginya oleh akun PRIMA, dan tidak bisa disimpulkan dari subfoldernya. Periksa langsung di Drive.
        </div>
      )}
    </div>
  );
}

function HasilUjiTabel({ hasil }: { hasil: HasilUji }) {
  return (
    <div className="ap-table-wrap" style={{ marginTop: 12 }}>
      <table className="ap-table">
        <thead><tr><th>Tujuan</th><th>Hasil</th><th>Berkas lama</th><th>Keterangan</th></tr></thead>
        <tbody>
          {hasil.tujuan.map((t) => (
            <tr key={t.tujuan}>
              <td>{LABEL_TUJUAN[t.tujuan]}</td>
              <td>
                {t.ok ? <span className="ap-badge badge-green">OK{t.ms != null ? ` · ${t.ms} ms` : ''}</span>
                  : t.kode === 'kosong' ? <span className="ap-badge badge-gray">BELUM DIATUR</span>
                  : <span className="ap-badge badge-red">GAGAL</span>}
              </td>
              <td>{t.lama.diperiksa ? `${t.lama.terbaca}/${t.lama.diperiksa} terbaca` : '—'}</td>
              <td style={{ fontSize: 12, color: 'var(--ap-fg2)' }}>
                {t.kode ? SARAN_KODE[t.kode as KodeUji] : ''}
                {t.pesan ? <div style={{ color: 'var(--ap-dim)', marginTop: 2 }}>{t.pesan}</div> : null}
                {t.sisaProbe ? <div style={{ color: 'var(--ap-warn-fg)', marginTop: 2 }}>Berkas uji tidak terhapus: {t.sisaProbe}</div> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Ringkasan yang ditulis `scripts/backup-db.js` tiap jalan (konsep §20). */
/** Cron "rapikan arsip" tiap 6 menit — lampiran pindah ke satu folder per catatan (BBA, Usulan, LKJIP) di Drive terpusat. */
function ArsipFolder({ a }: { a: StatusArsip | null }) {
  if (!a) return <div style={{ fontSize: 12, color: 'var(--ap-dim)' }}>Belum bisa dibaca. Jalankan <code>docs/migrations/migration-drive-arsip-folder.sql</code> dulu.</div>;
  return (
    <div style={{ fontSize: 12, lineHeight: 1.6 }}>
      <div><b>{a.rapi}</b> rapi · <b>{a.menunggu}</b> menunggu{a.galat ? <> · <b style={{ color: 'var(--ap-bad-fg)' }}>{a.galat} gagal</b></> : null}</div>
      <div style={{ color: 'var(--ap-dim)' }}>
        Lampiran BBA (surat penawaran, rencana, buku aset), Usulan, dan LKJIP (gambar, arsip versi) dirapikan otomatis oleh tugas <code>/api/cron/drive-arsip</code> tiap 6 menit,
        sedikit demi sedikit (paling banyak 200 langkah atau 90 detik sekali jalan), dan hanya bila folder induk dipakai. Berkas lama ikut dirapikan bertahap.
        Tidak ada berkas yang dihapus. Berkas yang dipakai dua catatan mendapat pintasan di catatan kedua.
      </div>
      {a.contohGalat.map((g, i) => <div key={i} style={{ color: 'var(--ap-bad-fg)' }}>{g}</div>)}
    </div>
  );
}

/** Laporan modul di Drive (CONCEPT-drive-laporan-modul §7): sakelar per modul + tautan folder untuk dibagikan per modul. */
function LaporanModul({ l, onUbah }: { l: StatusLaporanModul | null; onUbah: (l: StatusLaporanModul) => void }) {
  const [sibuk, setSibuk] = useState<ModulLaporan | 'kirim' | null>(null);
  if (!l) return <div style={{ fontSize: 12, color: 'var(--ap-dim)' }}>Belum bisa dibaca. Jalankan <code>docs/migrations/migration-drive-laporan.sql</code> dulu.</div>;

  async function atur(modul: ModulLaporan, nyala: boolean) {
    setSibuk(modul);
    try {
      const r = await fetchJson<{ laporanModul: StatusLaporanModul }>('/api/admin/drive', { method: 'POST', body: JSON.stringify({ aksi: 'laporan_atur', modul, nyala }) });
      if (!r.ok) { toast.error(r.message); return; }
      onUbah((r as unknown as { laporanModul: StatusLaporanModul }).laporanModul);
    } finally { setSibuk(null); }
  }
  async function kirim() {
    setSibuk('kirim');
    try {
      const r = await fetchJson<{ hasil: HasilKirimLaporan; laporanModul: StatusLaporanModul }>('/api/admin/drive', { method: 'POST', body: JSON.stringify({ aksi: 'laporan_kirim' }) });
      if (!r.ok) { toast.error(r.message); return; }
      const j = r as unknown as { hasil: HasilKirimLaporan; laporanModul: StatusLaporanModul };
      onUbah(j.laporanModul);
      const h = j.hasil;
      if (h.status === 'selesai') toast.success(ringkasKirimLaporan(h, 'tombol'));
      else toast.warning(h.status === 'sibuk' ? 'Pengiriman lain sedang berjalan. Coba lagi sebentar.'
        : h.status === 'mati' ? 'Belum ada modul yang dinyalakan.' : 'Folder induk Drive belum diatur.');
    } finally { setSibuk(null); }
  }

  return (
    <div style={{ fontSize: 12, lineHeight: 1.6 }}>
      {!l.diatur && <Banner warna="kuning">Folder induk Drive belum diatur. Laporan modul hanya dikirim ke subfolder <b>08 Laporan Modul</b> di bawah folder induk.</Banner>}
      <div className="ap-table-wrap">
        <table className="ap-table">
          <thead><tr><th>Modul</th><th>Isi</th><th>Status</th><th>Folder</th><th></th></tr></thead>
          <tbody>
            {l.modul.map((m) => (
              <tr key={m.modul}>
                <td><b>{m.label}</b></td>
                <td style={{ color: 'var(--ap-dim)' }}>{ISI_MODUL_LAPORAN[m.modul]}</td>
                <td>
                  {m.manual ? <span className="ap-badge badge-green">MANUAL</span>
                    : !m.tersedia ? <span className="ap-badge badge-gray">MENYUSUL</span>
                    : m.nyala ? <span className="ap-badge badge-green">NYALA</span> : <span className="ap-badge badge-gray">MATI</span>}
                  {m.manual && <div style={{ color: 'var(--ap-dim)' }}>Diunggah saat tombol Simpan Versi / Finalisasi ditekan di editor.</div>}
                  {(m.tersedia || m.manual) && (m.berkas || m.menunggu || m.galat) ? (
                    <div style={{ color: 'var(--ap-dim)' }}>
                      {m.berkas} berkas{m.menunggu ? ` · ${m.menunggu} menunggu` : ''}{m.terakhir ? ` · terakhir ${m.terakhir}` : ''}
                    </div>
                  ) : null}
                  {m.galat ? <div style={{ color: 'var(--ap-bad-fg)' }}>{m.galat} gagal{m.contohGalat.length ? `: ${m.contohGalat.join(' · ')}` : ''}</div> : null}
                  {m.luar.length ? <div style={{ color: 'var(--ap-warn-fg)' }}>Disunting di Drive lalu tertimpa: {m.luar.join(' · ')}</div> : null}
                </td>
                <td>{m.folder_id ? <a href={tautanFolder(m.folder_id)} target="_blank" rel="noreferrer">Buka folder {m.label}</a> : <span style={{ color: 'var(--ap-dim)' }}>belum dibuat</span>}</td>
                <td>
                  {m.tersedia && (
                    <PrimaButton variant={m.nyala ? 'ghost' : 'success'} size="sm" disabled={sibuk !== null} onClick={() => void atur(m.modul, !m.nyala)}>
                      {m.nyala ? 'Matikan' : 'Nyalakan'}
                    </PrimaButton>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 10 }}>
        <PrimaButton variant="primary" size="sm" iconLeft={<PlayCircle size={12} />} disabled={sibuk !== null || !l.modul.some((m) => m.nyala)} onClick={() => void kirim()}>
          {sibuk === 'kirim' ? 'Mengirim…' : 'Kirim sekarang'}
        </PrimaButton>
      </div>
      <div style={{ color: 'var(--ap-dim)', marginTop: 8 }}>
        Salinannya satu arah. Berkas Excel dan Word tiap modul disalin oleh tugas <code>/api/cron/drive-laporan</code> tiap 10 menit ke <b>08 Laporan Modul/&lt;Modul&gt;/&lt;Tahun&gt;</b>,
        hanya bila isinya berubah dan sudah tidak disentuh selama 2 menit. Laporan tahun lalu masih diperbarui sampai 31 Maret, setelah itu tidak diubah lagi. Kalau sebuah catatan dihapus di PRIMA, berkasnya dipindah ke <b>_Dihapus</b>, tidak dihapus.
      </div>
      <div style={{ color: 'var(--ap-warn-fg)', marginTop: 6 }}>
        Berkas di Drive tidak mengikuti hak akses PRIMA. Bagikan tiap folder modul hanya kepada orang yang berhak, sebagai <b>Viewer</b> bila tidak boleh menyunting. Perubahan yang dibuat di Drive akan tertimpa kiriman berikutnya.
      </div>
    </div>
  );
}

function SalinanLampiran({ r }: { r: RingkasSalinan | null }) {
  const teks = { fontSize: 12.5, color: 'var(--ap-fg2)', lineHeight: 1.7 } as const;
  if (!r) {
    return (
      <div style={teks}>
        Belum ada. Salinan dibuat skrip backup harian (<code>scripts/backup-db.js</code>) sesudah backup database.
        Jalankan sekali di server untuk memulai.
      </div>
    );
  }
  const perlu = r.total - r.lokal.hilang;
  const lokalLengkap = r.lokal.ada >= perlu;
  const driveLengkap = r.drive.aktif && r.drive.ada >= r.total - r.drive.hilang;
  const lencana = (lengkap: boolean, tertunda: number) => lengkap
    ? <span className="ap-badge badge-green">LENGKAP</span>
    : <span className="ap-badge badge-yellow">{tertunda ? 'BERLANJUT BESOK' : 'BELUM LENGKAP'}</span>;
  return (
    <div style={teks}>
      <div>Terakhir jalan {r.waktu} · {r.total} lampiran tercatat (usulan, BBA, LKJIP, arsip Word LKJIP).</div>
      <div style={{ marginTop: 6 }}>
        <b>Di laptop server</b> {lencana(lokalLengkap, r.lokal.tertunda)}: {r.lokal.ada} berkas, {ukuranBerkas(r.lokal.byte)}
        {r.lokal.baru ? `, ${r.lokal.baru} baru` : ''}{r.lokal.gagal ? `, ${r.lokal.gagal} gagal` : ''}
        {r.lokal.tertunda ? `, ${r.lokal.tertunda} menunggu jalan berikutnya` : ''}
        <div style={{ fontSize: 11.5, color: 'var(--ap-dim)', fontFamily: "'JetBrains Mono', monospace" }}>{r.lokal.folder}</div>
      </div>
      <div style={{ marginTop: 6 }}>
        <b>Di Drive</b> {r.drive.aktif ? <>{lencana(driveLengkap, r.drive.tertunda)}: {r.drive.ada} salinan di folder &quot;06 Salinan Lampiran&quot;
          {r.drive.baru ? `, ${r.drive.baru} baru` : ''}{r.drive.gagal ? `, ${r.drive.gagal} gagal` : ''}
          {r.drive.tertunda ? `, ${r.drive.tertunda} menunggu jalan berikutnya` : ''}</>
          : <span className="ap-badge badge-gray">TIDAK JALAN</span>}
      </div>
      {(r.lokal.hilang > 0 || r.drive.hilang > 0) && (
        <div style={{ marginTop: 6, color: 'var(--ap-warn-fg)' }}>
          {Math.max(r.lokal.hilang, r.drive.hilang)} lampiran sudah tidak ada di Drive (dihapus sebelum sempat disalin) dan tidak bisa disalin lagi.
        </div>
      )}
      {r.pesan ? <div style={{ marginTop: 6, color: 'var(--ap-dim)' }}>{r.pesan}</div> : null}
      <div style={{ fontSize: 11.5, color: 'var(--ap-dim)', marginTop: 8 }}>
        Salinan di laptop tetap aman kalau akun Google bermasalah. Salinan di Drive tetap aman kalau berkas aslinya terhapus.
        Berkas di laptop tidak terenkripsi, jadi folder itu jangan dibagikan. Cadangan JSON BLUD tidak ikut karena isinya sudah ada di backup database.
      </div>
    </div>
  );
}

const KELAS_BBA: Record<KeadaanBbaDrive, string> = { aman: 'badge-green', menunggu: 'badge-cyan', ditahan: 'badge-yellow', galat: 'badge-red' };

/** K6 — baca saja. Tindakan (tinjau, timpa, kirim sekarang) tetap di Buku Besar Aset: butuh izin per lembar BBA. */
function LaporanBba({ l }: { l: StatusLaporanBba | null }) {
  if (!l) return <div style={{ fontSize: 12, color: 'var(--ap-dim)' }}>Status laporan BBA tidak terbaca.</div>;
  if (!l.diatur) return <div style={{ fontSize: 12, color: 'var(--ap-dim)' }}>Belum dikirim: salinan laporan BBA hanya jalan bila folder induk Drive diatur.</div>;
  return (
    <>
      {l.terakhir && (
        <div style={{ fontSize: 12, color: l.terakhir.ok ? 'var(--ap-dim)' : 'var(--ap-bad-fg)', marginBottom: 8 }}>
          Putaran terakhir {l.terakhir.pada}: {l.terakhir.pesan}
        </div>
      )}
      {l.baris.length === 0
        ? <div style={{ fontSize: 12, color: 'var(--ap-dim)' }}>Belum ada berkas yang dijaga.</div>
        : <div className="ap-table-wrap">
            <table className="ap-table">
              <thead><tr><th>Berkas</th><th>Keadaan</th><th>Terakhir terkirim</th><th>Keterangan</th></tr></thead>
              <tbody>
                {l.baris.map((b) => (
                  <tr key={b.kunci}>
                    <td>{b.judul}</td>
                    <td><span className={`ap-badge ${KELAS_BBA[b.keadaan]}`}>{LABEL_KEADAAN_BBA[b.keadaan]}</span></td>
                    <td style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5 }}>{b.terkirim_pada ?? '—'}</td>
                    <td style={{ fontSize: 11.5, color: b.keadaan === 'galat' ? 'var(--ap-bad-fg)' : 'var(--ap-fg2)' }}>
                      {b.keadaan === 'ditahan'
                        ? `Disunting di Drive${b.oleh ? ` oleh ${b.oleh}` : ''}${b.hari_ditahan !== null ? `, ${b.hari_ditahan} hari lalu` : ''}. Menunggu ditinjau di BBA.`
                        : b.keadaan === 'galat' ? b.galat
                          : b.keadaan === 'menunggu' ? 'Isi PRIMA berubah, terkirim pada putaran berikutnya.' : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
      <div style={{ fontSize: 11.5, color: 'var(--ap-dim)', marginTop: 8 }}>
        Hanya dibaca. Meninjau, menimpa, atau mengirim sekarang dilakukan di Buku Besar Aset oleh pemegang aksesnya.
        Ditahan lebih dari {BATAS_TAHAN_BBA_HARI} hari muncul kuning di Pemeriksaan.
      </div>
    </>
  );
}

export function TabDriveBackup() {
  const [s, setS] = useState<(StatusDrive & { arsipFolder?: StatusArsip | null; laporanModul?: StatusLaporanModul | null; laporanBba?: StatusLaporanBba | null }) | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [isian, setIsian] = useState('');
  const [sibuk, setSibuk] = useState<'uji' | 'induk' | null>(null);
  const [hasilBaru, setHasilBaru] = useState<HasilUji | null>(null);

  const muat = useCallback(async () => {
    const r = await fetchJson<StatusDrive>('/api/admin/drive');
    if (!r.ok) { setGalat(r.message); return; }
    setGalat(null);
    const st = r as unknown as StatusDrive;
    setS(st);
    setIsian((lama) => lama || (st.induk.asal === 'panel' ? st.induk.id : ''));
  }, []);

  useEffect(() => { const t = setTimeout(() => { void muat(); }, 0); return () => clearTimeout(t); }, [muat]);

  async function uji() {
    setSibuk('uji');
    try {
      const r = await fetchJson<{ hasil: HasilUji }>('/api/admin/drive', { method: 'POST', body: JSON.stringify({ aksi: 'uji' }) });
      if (!r.ok) { toast.error(r.message); return; }
      const hasil = (r as unknown as { hasil: HasilUji }).hasil;
      setHasilBaru(hasil);
      const gagal = hasil.tujuan.filter((t) => !t.ok && t.kode !== 'kosong').length;
      if (gagal) toast.error(`${gagal} tujuan gagal diuji. Lihat tabel hasil.`); else toast.success('Semua tujuan yang diatur lulus uji.');
      void muat();
    } finally { setSibuk(null); }
  }

  async function simpanInduk(nilai: string) {
    const v = bacaIdFolder(nilai);
    const ok = await confirmDialog({
      title: v ? 'Pakai folder induk ini?' : 'Kosongkan folder induk?',
      message: v
        ? 'Unggahan dan backup berikutnya akan masuk ke subfolder di dalam folder ini, yang dibuat otomatis. Berkas lama tidak dipindah dan tetap bisa dibuka.\n\nPastikan akses folder ini "Dibatasi" (Restricted) di Google Drive, karena subfolder mengikuti aksesnya.'
        : 'Isian panel dihapus. PRIMA kembali memakai GOOGLE_DRIVE_FOLDER_ID_ROOT di .env.local, atau folder per tujuan bila itu juga kosong.',
      confirmLabel: v ? 'Pakai' : 'Kosongkan',
    });
    if (!ok) return;
    setSibuk('induk');
    try {
      const r = await fetchJson('/api/admin/drive', { method: 'POST', body: JSON.stringify({ aksi: 'atur_induk', folder_id: v }) });
      if (!r.ok) { toast.error(r.message); return; }
      toast.success(v ? 'Folder induk disimpan. Tekan UJI SEKARANG untuk membuat & memeriksa subfolder.' : 'Folder induk panel dikosongkan.');
      setIsian(v);
      void muat();
    } finally { setSibuk(null); }
  }

  if (galat) return <Banner warna="merah">{galat}</Banner>;
  if (!s) return <div style={{ fontSize: 12, color: 'var(--ap-dim)' }}>Memuat…</div>;

  const uji_ = hasilBaru ?? s.ujiTerakhir;
  const kuota = uji_?.akun;

  return (
    <div>
      <div className="ap-section-title">DRIVE &amp; BACKUP</div>

      {!s.tabelAda && (
        <Banner warna="kuning">
          Tabel catatan Drive belum ada. Jalankan <code>docs/migrations/migration-drive-arsip.sql</code> di MySQL server.
          Sebelum itu dijalankan, unggahan tetap berjalan, tetapi kesehatan dan daftar backup di bawah masih kosong.
        </Banner>
      )}
      {s.backup.tingkat !== 'aman' && (
        <Banner warna={s.backup.tingkat === 'merah' ? 'merah' : s.backup.tingkat === 'kuning' ? 'kuning' : 'info'}>
          {s.backup.kalimat} Panduan: <code>docs/panduan/PANDUAN-instalasi-prima.md</code> §14.
        </Banner>
      )}

      <div className="ap-card" style={{ marginBottom: 16 }}>
        <div className="ap-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><HardDrive size={14} /> Folder induk</div>
        <div style={{ fontSize: 12.5, color: 'var(--ap-fg2)', marginBottom: 10, lineHeight: 1.6 }}>
          {s.induk.id
            ? <>Berlaku: <a href={tautanFolder(s.induk.id)} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ap-aksen)' }}>{potongId(s.induk.id)}</a>{' '}
                <span className="ap-badge badge-cyan">{s.induk.asal === 'panel' ? 'DARI PANEL' : 'DARI .env.local'}</span>
                {' '}Tiap tujuan memakai subfolder sendiri di dalamnya, mengalahkan GOOGLE_DRIVE_FOLDER_ID_* lainnya.</>
            : <>Tidak dipakai. Tiap tujuan memakai GOOGLE_DRIVE_FOLDER_ID_* di <code>.env.local</code>.</>}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <input className="ap-input" value={isian} onChange={(e) => setIsian(e.target.value)} placeholder="Tempel URL folder Drive atau ID-nya"
            aria-label="ID folder induk Drive" style={{ flex: '1 1 280px', maxWidth: 420, fontFamily: "'JetBrains Mono', monospace" }} />
          <PrimaButton variant="primary" size="sm" iconLeft={<Save size={12} />} disabled={sibuk !== null || !isian.trim()} onClick={() => void simpanInduk(isian)}>Simpan</PrimaButton>
          {s.induk.asal === 'panel' && (
            <PrimaButton variant="ghost" size="sm" disabled={sibuk !== null} onClick={() => void simpanInduk('')}>Kosongkan</PrimaButton>
          )}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--ap-dim)', marginTop: 8 }}>
          Berkas lama tidak dipindah dan tetap bisa dibuka. Atur akses folder ini menjadi &quot;Dibatasi&quot; (Restricted) di Drive, karena subfolder mengikuti aksesnya.
        </div>
      </div>

      <div className="ap-card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div className="ap-card-title" style={{ margin: 0 }}>Sambungan Google Drive</div>
          <PrimaButton variant="success" size="sm" iconLeft={<PlayCircle size={12} />} disabled={sibuk !== null} onClick={() => void uji()}>
            {sibuk === 'uji' ? 'Menguji…' : 'UJI SEKARANG'}
          </PrimaButton>
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--ap-fg2)', marginTop: 10, lineHeight: 1.6 }}>
          {uji_ ? <>
            Uji terakhir {uji_.waktu}
            {kuota?.email ? <> · akun <b>{kuota.email}</b></> : null}
            {kuota ? <> · terpakai {ukuranBerkas(kuota.terpakai)}{kuota.batas ? ` dari ${ukuranBerkas(kuota.batas)}` : ''}
              {kuota.batas && kuota.terpakai != null && kuota.terpakai / kuota.batas > 0.8 ? <span className="ap-badge badge-yellow" style={{ marginLeft: 6 }}>HAMPIR PENUH</span> : null}</> : null}
            {uji_.galatAkun ? <div style={{ color: 'var(--ap-bad-fg)' }}>Akun tidak terbaca: {uji_.galatAkun}</div> : null}
          </> : 'Belum pernah diuji.'}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--ap-dim)', marginTop: 6 }}>
          Uji ini menulis, membaca, lalu menghapus satu berkas kecil di tiap folder, dan memastikan berkas lama masih bisa dibaca. Kalau folder induk dipakai, subfolder yang belum ada ikut dibuat.
        </div>
        {uji_?.berbagi && <HasilBerbagi b={uji_.berbagi} />}
        {uji_ && <HasilUjiTabel hasil={uji_} />}
      </div>

      <div className="ap-card" style={{ marginBottom: 16 }}>
        <div className="ap-card-title">Kesehatan per tujuan</div>
        <div className="ap-table-wrap">
          <table className="ap-table">
            <thead><tr><th>Tujuan</th><th>Folder</th><th>Sambungan terakhir berhasil</th><th>Terakhir gagal</th></tr></thead>
            <tbody>
              {s.tujuan.map((t) => (
                <tr key={t.tujuan}>
                  <td>{LABEL_TUJUAN[t.tujuan]}</td>
                  <td>
                    {!t.terkonfigurasi ? <span className="ap-badge badge-gray">BELUM DIATUR</span>
                      : t.folderId ? <a href={tautanFolder(t.folderId)} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ap-aksen)', fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5 }}>{potongId(t.folderId)}</a>
                      : <span style={{ fontSize: 11.5, color: 'var(--ap-dim)' }}>dibuat saat pertama dipakai</span>}
                  </td>
                  <td>{t.kesehatan?.terakhir_ok ?? '—'}{t.kesehatan?.jumlah_ok ? <span style={{ color: 'var(--ap-dim)' }}> · {t.kesehatan.jumlah_ok}×</span> : null}</td>
                  <td style={{ fontSize: 12 }}>
                    {t.kesehatan?.terakhir_gagal ? <>
                      <span style={{ color: (t.kesehatan.terakhir_ok ?? '') < t.kesehatan.terakhir_gagal ? 'var(--ap-bad-fg)' : 'var(--ap-dim)' }}>{t.kesehatan.terakhir_gagal}</span>
                      {t.kesehatan.kode ? <div style={{ color: 'var(--ap-fg2)' }}>{SARAN_KODE[t.kesehatan.kode as KodeUji] ?? t.kesehatan.kode}</div> : null}
                      {t.kesehatan.pesan ? <div style={{ color: 'var(--ap-dim)' }}>{t.kesehatan.pesan}</div> : null}
                    </> : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* 7 Des 2026: kolom ini dibaca sebagai "backup terakhir", padahal Uji yang berhasil ikut mengisinya. */}
        <div style={{ fontSize: 11.5, lineHeight: 1.6, color: 'var(--ap-dim)', marginTop: 8 }}>
          Kolom sambungan mencatat unggahan atau Uji terakhir yang berhasil ke folder itu, bukan tanggal backup. Tanggal backup
          yang sebenarnya ada di daftar Backup database terbaru di bawah.
        </div>
      </div>

      <div className="ap-card" style={{ marginBottom: 16 }}>
        <div className="ap-card-title">Arsip lampiran per catatan</div>
        <ArsipFolder a={s.arsipFolder ?? null} />
      </div>

      <div className="ap-card" style={{ marginBottom: 16 }}>
        <div className="ap-card-title">Laporan modul di Drive</div>
        <LaporanModul l={s.laporanModul ?? null} onUbah={(laporanModul) => setS((lama) => (lama ? { ...lama, laporanModul } : lama))} />
      </div>

      <div className="ap-card" style={{ marginBottom: 16 }}>
        <div className="ap-card-title">Laporan Buku Besar Aset di Drive</div>
        <LaporanBba l={s.laporanBba ?? null} />
      </div>

      <div className="ap-card" style={{ marginBottom: 16 }}>
        <div className="ap-card-title">Salinan kedua lampiran</div>
        <SalinanLampiran r={s.salinan} />
      </div>

      <div className="ap-card">
        <div className="ap-card-title">Backup database terbaru</div>
        {s.arsip.length === 0
          ? <div style={{ fontSize: 12, color: 'var(--ap-dim)' }}>Belum ada backup yang tercatat. Jalankan <code>node scripts/backup-db.js</code> di server.</div>
          : <div className="ap-table-wrap">
              <table className="ap-table">
                <thead><tr><th>Berkas</th><th>Ukuran</th><th>Diunggah</th><th>SHA-256</th></tr></thead>
                <tbody>
                  {s.arsip.map((a) => (
                    <tr key={a.file_id}>
                      <td style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5 }}>{a.nama}</td>
                      <td>{ukuranBerkas(a.ukuran)}</td>
                      <td>{a.dibuat ?? '—'}</td>
                      <td style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11.5 }}>{a.sha256 ? a.sha256.slice(0, 8) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>}
        <div style={{ fontSize: 11.5, color: 'var(--ap-dim)', marginTop: 8 }}>
          Untuk memulihkan, unduh berkasnya dari Drive lalu ikuti <code>docs/panduan/PANDUAN-instalasi-prima.md</code> §15.3. Coba pulihkan setidaknya tiap 6 bulan.
        </div>
      </div>
    </div>
  );
}
