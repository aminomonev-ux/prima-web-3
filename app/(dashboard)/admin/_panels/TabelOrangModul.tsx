'use client';
// app/(dashboard)/admin/_panels/TabelOrangModul.tsx — Pusat Akses → "Semua orang": orang × menu satu modul.
// Konsep: docs/konsep/sistem/CONCEPT-pusat-kendali.md §2.4 W6 (kasus dua akun RUMAH TANGGA) + §2.4a (pindah dari tab Peran).
//
// Aturan sel (pilihan sah, siklus, tugas, perkecualian yang disimpan) di lib/admin/tabel-orang-menu.ts —
// sama dengan berkas orang di Pusat Akses. Yang menulis satu tombol Simpan, satu transaksi.
//
// Pengingat belum-tersimpan TIDAK dipasang di sini: slotnya satu per halaman (`belum-tersimpan.ts`),
// dan berkas orang hidup di tab yang sama. Jumlah yang belum disimpan dilaporkan ke induk (`onKotor`).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RotateCcw, Save, FileSpreadsheet, Search, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import PrimaButton from '@/components/ui/PrimaButton';
import { confirmDialog } from '@/components/ui/ConfirmDialog';
import { ROLE_LABELS } from '@/lib/constants';
import { MENU_APPS, type InfoMenu, type Izin } from '@/lib/registry/menu-apps';
import { LABEL_IZIN, tugasYangCocok, type Tugas } from '@/lib/admin/tugas-menu';
import { izinBerikutnya, khususUntukDisimpan, pasangTugas, pilihanSah, sidikPeta } from '@/lib/admin/tabel-orang-menu';
import { tanggalHariIniWIB } from '@/lib/shared/waktu-wib';

interface Orang {
  id: number; username: string; nama: string | null; role: string; status: string;
  bawaan: Record<string, Izin>; khusus: Record<string, Izin>; efektif: Record<string, Izin>; versi: string;
}
interface Data { appKey: string; label: string; menus: InfoMenu[]; tugas: Tugas[]; orang: Orang[]; superAdmin: number }

const KELAS: Record<Izin, string> = { EDIT: 'ubah', LIHAT: 'lihat', TIDAK: 'tutup' };

export function TabelOrangModul({ isSA, modulAwal, onBukaOrang, onKotor }: {
  isSA: boolean;
  /** Modul yang dibuka lebih dulu — tautan "Bandingkan di tabel" dari berkas orang. */
  modulAwal?: string;
  /** Nama orang jadi tautan ke berkasnya. Induk yang bertanya dulu soal isian belum tersimpan. */
  onBukaOrang?: (userId: number) => void;
  onKotor?: (jumlahOrang: number) => void;
}) {
  const [appKey, setAppKey] = useState(() => MENU_APPS.find(a => a.key === modulAwal)?.key ?? MENU_APPS[0].key);
  const [data, setData] = useState<Data | null>(null);
  const [draf, setDraf] = useState<Record<number, Record<string, Izin>>>({});
  const [muat, setMuat] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [cari, setCari] = useState('');
  const [saringPeran, setSaringPeran] = useState('');

  const muatData = useCallback(async (app: string) => {
    setMuat(true);
    try {
      const r = await fetch(`/api/admin/menu-access/orang?appKey=${encodeURIComponent(app)}`, { cache: 'no-store' });
      const j = await r.json() as { ok: boolean; message?: string } & Partial<Data>;
      if (!j.ok) { toast.error(j.message ?? 'Gagal memuat.'); setData(null); return; }
      setData(j as Data);
      setDraf(Object.fromEntries((j.orang ?? []).map(o => [o.id, { ...o.efektif }])));
    } catch {
      toast.error('Gagal memuat daftar orang.');
    } finally { setMuat(false); }
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- pola muat-awal panel Admin
  useEffect(() => { void muatData(appKey); }, [appKey, muatData]);

  const berubah = useMemo(() => (data?.orang ?? []).filter(o => {
    const d = draf[o.id];
    return d && sidikPeta(khususUntukDisimpan(d, o.bawaan)) !== sidikPeta(o.khusus);
  }), [data, draf]);

  const jumlahBerubah = berubah.length;
  useEffect(() => {
    onKotor?.(jumlahBerubah);
    return () => onKotor?.(0);
  }, [jumlahBerubah, onKotor]);

  async function gantiModul(app: string) {
    if (app === appKey) return;
    if (berubah.length && !(await confirmDialog({
      title: 'Buang perubahan?', message: `Perubahan untuk ${berubah.length} orang belum disimpan. Kalau pindah modul, perubahan itu hilang.`,
      confirmLabel: 'Buang & pindah', variant: 'danger',
    }))) return;
    setAppKey(app);
  }

  const daftarPeran = useMemo(() => [...new Set((data?.orang ?? []).map(o => o.role))], [data]);
  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return (data?.orang ?? []).filter(o =>
      (!saringPeran || o.role === saringPeran)
      && (!q || o.username.toLowerCase().includes(q) || (o.nama ?? '').toLowerCase().includes(q)));
  }, [data, cari, saringPeran]);

  function ubahSel(o: Orang, key: string) {
    if (!isSA) return;
    const sah = pilihanSah(appKey, key, o.role);
    setDraf(p => ({ ...p, [o.id]: { ...p[o.id], [key]: izinBerikutnya(p[o.id]?.[key] ?? o.efektif[key], sah) } }));
  }

  function pakaiTugas(o: Orang, nama: string) {
    const t = data?.tugas.find(x => x.nama === nama);
    if (!t || !data) return;
    setDraf(p => ({ ...p, [o.id]: pasangTugas(appKey, o.role, t, data.menus, o.bawaan) }));
  }

  async function simpan() {
    if (!data || berubah.length === 0) return;
    setSibuk(true);
    try {
      const r = await fetch('/api/admin/menu-access/orang', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appKey,
          perubahan: berubah.map(o => ({ userId: o.id, roleAwal: o.role, izin: khususUntukDisimpan(draf[o.id], o.bawaan), versi: o.versi })),
        }),
      });
      const j = await r.json() as { ok: boolean; message?: string; ditulis?: number; code?: string };
      if (!j.ok) {
        toast.error(j.message ?? 'Gagal menyimpan.');
        if (j.code === 'BERUBAH' || j.code === 'PERAN_BERUBAH') await muatData(appKey);
        return;
      }
      toast.success(`Izin menu ${j.ditulis ?? berubah.length} orang tersimpan.`);
      await muatData(appKey);
    } catch {
      toast.error('Gagal menyimpan.');
    } finally { setSibuk(false); }
  }

  async function unduh() {
    if (!data) return;
    try {
      const [{ loadExcelJs, downloadWorkbook }, { tulisTabelExcel }] = await Promise.all([
        import('@/lib/shared/excel-export'), import('@/lib/shared/tabel-dokumen'),
      ]);
      const ExcelJS = await loadExcelJs();
      const wb = new ExcelJS.Workbook();
      const stempel = tanggalHariIniWIB();
      // Yang diunduh = keadaan TERSIMPAN (efektif dari server), bukan draf yang belum disimpan.
      tulisTabelExcel(wb.addWorksheet('Siapa bisa apa'), {
        kop: { judul: `SIAPA BISA APA: ${data.label.toUpperCase()}`, subjudul: 'ADMIN PANEL PRIMA', periode: `PER ${stempel}`, modul: 'ADMIN PANEL' },
        kolom: [
          { judul: 'Username', lebar: 18 }, { judul: 'Nama', lebar: 24 }, { judul: 'Peran', lebar: 18 }, { judul: 'Status', lebar: 10 },
          ...data.menus.map(m => ({ judul: m.label, lebar: 12 })),
          { judul: 'Tugas', lebar: 18 }, { judul: 'Perkecualian', lebar: 12 },
        ],
        baris: data.orang.map(o => ({ sel: [
          o.username, o.nama ?? '', ROLE_LABELS[o.role] ?? o.role, o.status,
          ...data.menus.map(m => LABEL_IZIN[o.efektif[m.key] ?? 'LIHAT'] + (o.khusus[m.key] ? ' *' : '')),
          tugasYangCocok(o.efektif, data.tugas, data.menus, o.bawaan) ?? 'campuran',
          Object.keys(o.khusus).length,
        ] })),
        catatan: ['Tanda * = diatur khusus untuk orang itu (bukan bawaan perannya). Super Admin tidak dicantumkan: selalu boleh mengubah semua menu.'],
        mendatar: true,
      });
      await downloadWorkbook(wb, `Siapa-Bisa-Apa-${appKey}-${stempel}.xlsx`);
    } catch (e) {
      console.error('[Siapa bisa apa]', e);
      toast.error('Gagal menyusun berkas Excel.');
    }
  }

  return (
    <div>
      <div className="ap-row" style={{ gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
        {MENU_APPS.map(a => (
          <button key={a.key} type="button" className={`ap-tom-modul${a.key === appKey ? ' aktif' : ''}`} onClick={() => void gantiModul(a.key)}>
            {a.label}
          </button>
        ))}
      </div>

      <div style={{ fontSize: 11, color: 'var(--ap-dim)', marginBottom: 12, lineHeight: 1.7 }}>
        Klik sel untuk bergantian antara <b>Ubah, Lihat, dan Tutup</b>. Sel pudar mengikuti perannya, sedangkan sel tebal bertitik diatur khusus untuk orang itu. Pilihan yang tidak berlaku untuk perannya tidak ditampilkan.
        {onBukaOrang && <> Klik nama untuk membuka data orangnya (peran, status, akses modul).</>}
        {data && data.superAdmin > 0 && <> {data.superAdmin} Super Admin tidak dicantumkan (selalu boleh semua).</>}
      </div>

      <div className="ap-row" style={{ gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <div className="ap-tom-cari">
          <Search size={13}/>
          <input className="ap-input" placeholder="Cari nama / username…" value={cari} onChange={e => setCari(e.target.value)} aria-label="Cari orang"/>
        </div>
        <select className="ap-select" value={saringPeran} onChange={e => setSaringPeran(e.target.value)} aria-label="Saring peran">
          <option value="">Semua peran</option>
          {daftarPeran.map(r => <option key={r} value={r}>{ROLE_LABELS[r] ?? r}</option>)}
        </select>
        <PrimaButton variant="success" size="sm" iconLeft={<FileSpreadsheet size={13}/>} onClick={() => void unduh()} disabled={!data || muat}>
          Siapa bisa apa (Excel)
        </PrimaButton>
      </div>

      {muat || !data ? (
        <div style={{ fontSize: 12, color: 'var(--ap-dim)' }}>{muat ? 'Memuat…' : 'Tidak ada data.'}</div>
      ) : data.orang.length === 0 ? (
        <div style={{ fontSize: 12, color: 'var(--ap-dim)' }}>Belum ada orang (selain Super Admin) yang bisa masuk modul ini.</div>
      ) : (
        <div className="ap-table-wrap">
          <table className="ap-table ap-tom">
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>ORANG</th>
                <th style={{ textAlign: 'left' }}>TUGAS</th>
                {data.menus.map(m => <th key={m.key}>{m.label}</th>)}
                <th aria-label="Kembalikan"/>
              </tr>
            </thead>
            <tbody>
              {tampil.map(o => {
                const d = draf[o.id] ?? o.efektif;
                const khususDraf = khususUntukDisimpan(d, o.bawaan);
                const diubah = sidikPeta(khususDraf) !== sidikPeta(o.khusus);
                const cocok = tugasYangCocok(d, data.tugas, data.menus, o.bawaan);
                return (
                  <tr key={o.id} className={diubah ? 'ap-tom-diubah' : undefined}>
                    <td style={{ textAlign: 'left' }}>
                      {onBukaOrang ? (
                        <button type="button" className="ap-tom-nama" aria-label={`Buka berkas ${o.username}`} onClick={() => onBukaOrang(o.id)}>
                          {o.nama || o.username} <ArrowRight size={11}/>
                        </button>
                      ) : <div style={{ fontWeight: 700, color: 'var(--ap-fg)' }}>{o.nama || o.username}</div>}
                      <div style={{ fontSize: 10, color: 'var(--ap-dim)' }}>
                        {o.username} · {ROLE_LABELS[o.role] ?? o.role}{o.status !== 'AKTIF' ? ` · ${o.status}` : ''}
                        {' · '}{Object.keys(khususDraf).length ? `${Object.keys(khususDraf).length} khusus` : 'ikut peran'}
                      </div>
                    </td>
                    <td style={{ textAlign: 'left' }}>
                      {data.tugas.length === 0 ? <span style={{ color: 'var(--ap-dim)' }}>—</span> : (
                      <select className="ap-select ap-tom-tugas" value="" disabled={!isSA} aria-label={`Pasang tugas untuk ${o.username}`}
                        onChange={e => pakaiTugas(o, e.target.value)}>
                        <option value="">{cocok ? `✓ ${cocok}` : 'Pasang tugas…'}</option>
                        {data.tugas.map(t => <option key={t.nama} value={t.nama}>{t.nama}: {t.keterangan}</option>)}
                      </select>
                      )}
                    </td>
                    {data.menus.map(m => {
                      const v = d[m.key] ?? 'LIHAT';
                      const khusus = v !== o.bawaan[m.key];
                      const sah = pilihanSah(appKey, m.key, o.role);
                      return (
                        <td key={m.key}>
                          <button type="button" disabled={!isSA || sah.length < 2}
                            className={`ap-tom-sel ${KELAS[v]}${khusus ? ' khusus' : ''}`}
                            aria-label={`${m.label} ${o.username}: ${LABEL_IZIN[v]}${khusus ? ' (khusus)' : ' (ikut peran)'}`}
                            onClick={() => ubahSel(o, m.key)}>
                            {LABEL_IZIN[v]}{khusus && <span className="ap-tom-titik"/>}
                          </button>
                        </td>
                      );
                    })}
                    <td>
                      {isSA && Object.keys(khususDraf).length > 0 && (
                        <button type="button" className="ap-tom-balik" aria-label={`Kembalikan ${o.username} ke bawaan peran`}
                          onClick={() => setDraf(p => ({ ...p, [o.id]: { ...o.bawaan } }))}>
                          <RotateCcw size={12}/> Ikut peran
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {isSA && data && (
        <div className="ap-pa-kaki" style={{ marginTop: 12 }}>
          <span style={{ fontSize: 11, color: 'var(--ap-dim)' }}>
            {berubah.length ? <span className="ap-pa-belum">{berubah.length} orang belum disimpan</span> : 'Tidak ada perubahan.'}
          </span>
          <div className="ap-row" style={{ gap: 8 }}>
            <PrimaButton variant="ghost" size="sm" iconLeft={<RotateCcw size={13}/>} disabled={sibuk || berubah.length === 0}
              onClick={() => setDraf(Object.fromEntries(data.orang.map(o => [o.id, { ...o.efektif }])))}>
              Batalkan
            </PrimaButton>
            <PrimaButton variant="primary" size="sm" iconLeft={<Save size={13}/>} disabled={sibuk || berubah.length === 0} onClick={() => void simpan()}>
              Simpan {berubah.length ? `${berubah.length} orang` : ''}
            </PrimaButton>
          </div>
        </div>
      )}
    </div>
  );
}
