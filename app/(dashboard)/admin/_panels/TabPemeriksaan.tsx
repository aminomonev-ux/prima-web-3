'use client';
// app/(dashboard)/admin/_panels/TabPemeriksaan.tsx — P10 Pemeriksaan Mandiri.
//
// Tujuh pertanyaan yang selama ini butuh SQL manual, jadi tidak pernah ditanyakan
// sampai ada yang salah. Yang ditampilkan cuma temuan + jumlah + ke mana harus pergi.
//
// TIDAK ADA tombol perbaiki, dan itu keputusan, bukan kekurangan: perbaikan otomatis
// atas wewenang adalah cara tercepat membuat orang kehilangan akses tanpa ada yang
// tahu kenapa. Yang aman diperbaiki mesin (grant mubazir) pun tetap diserahkan ke
// manusia — kalau tidak, layar ini berhenti bisa dipercaya sebagai laporan.
import { useState } from 'react';
import { RefreshCw, AlertTriangle, AlertCircle, CheckCircle2, ChevronDown, ChevronRight } from 'lucide-react';
import PrimaButton from '@/components/ui/PrimaButton';
import type { Temuan } from '@/lib/admin/pemeriksaan';

const IKON = {
  merah:  <AlertCircle size={15}/>,
  kuning: <AlertTriangle size={15}/>,
  aman:   <CheckCircle2 size={15}/>,
} as const;

const KELAS = { merah: 'red', kuning: 'yellow', aman: 'green' } as const;

/**
 * Datanya dipegang `admin-client.tsx`, bukan komponen ini. Sebabnya lencana angka di
 * rel: ia harus menyala tanpa tabnya dibuka. Dua pemuat untuk satu fakta akan berarti
 * lencana dan isi layar bisa menyebut jumlah yang berbeda (L88).
 */
export function TabPemeriksaan(
  { temuan, loading, jam, err, onMuat, onKeAkses, onKeTab }:
  {
    temuan: Temuan[]; loading: boolean; jam: string; err: string; onMuat: () => void;
    /** T17 — buka berkas orang di Pusat Akses. Membuka saja; tidak ada yang ditulis. */
    onKeAkses: (userId: number) => void;
    /** Tahap 3 — buka tab yang membereskan temuan Kesehatan Sistem. */
    onKeTab: (tab: string) => void;
  },
) {
  const perluDilihat = temuan.filter(t => t.keparahan !== 'aman').length;
  // Pemeriksaan yang bersih diringkas jadi satu baris; rinciannya dibuka per baris.
  const [buka, setBuka] = useState<Record<string, boolean>>({});

  return (
    <div>
      <div className="ap-pm-kepala">
        <div className="ap-section-title" style={{margin:0,border:'none',padding:0}}>PEMERIKSAAN MANDIRI</div>
        <div className="ap-row" style={{gap:10}}>
          {jam && <span className="ap-pm-jam">data per {jam}</span>}
          <PrimaButton variant="ghost" size="sm" iconLeft={<RefreshCw size={12}/>} onClick={onMuat} disabled={loading}>
            {loading ? 'MEMERIKSA…' : 'PERIKSA ULANG'}
          </PrimaButton>
        </div>
      </div>

      {/* Tetap sebaris, BUKAN toast: kalau pemuatannya gagal, layarnya kosong — dan
          pesan yang menghilang sendiri membuat orang menatap halaman kosong tanpa tahu
          kenapa. Toast untuk yang lewat, spanduk untuk yang bertahan. */}
      {err && <div className="ap-sk-ingat" style={{marginBottom:12}}>{err}</div>}

      {!err && temuan.length > 0 && (
        <div className={perluDilihat ? 'ap-sk-ingat' : 'ap-pm-bersih'}>
          {perluDilihat
            ? <>{IKON.kuning}<span>{perluDilihat} dari {temuan.length} pemeriksaan menemukan hal yang perlu dilihat. Tidak ada yang diperbaiki otomatis. Semua keputusan ada di tangan Anda.</span></>
            : <>{IKON.aman}<span>Semua {temuan.length} pemeriksaan bersih.</span></>}
        </div>
      )}

      {GOLONGAN.map(g => {
        const isi = temuan.filter(t => (t.golongan ?? 'akses') === g.kunci);
        if (!isi.length) return null;
        // Yang perlu dilihat tampil sebagai kartu di atas; yang bersih diringkas jadi daftar satu baris per butir.
        // Dulu semuanya kartu setinggi isinya dalam satu kisi: satu kartu berincian meninggalkan ruang kosong di
        // bawah kartu-kartu sebarisnya, dan 14 paragraf "bersih" menenggelamkan satu yang perlu dibaca.
        const perlu = isi.filter(t => t.keparahan !== 'aman');
        const bersih = isi.filter(t => t.keparahan === 'aman');
        return (
          <section key={g.kunci} className="ap-pm-golongan">
            <div className="ap-pm-golongan-judul">{g.judul}</div>
            {perlu.length > 0 && (
              <div className="ap-pm-daftar">
                {perlu.map(t => <KartuTemuan key={t.id} t={t} onKeAkses={onKeAkses} onKeTab={onKeTab}/>)}
              </div>
            )}
            {bersih.length > 0 && (
              <div className="ap-card ap-pm-bersih-daftar">
                <div className="ap-pm-bersih-judul">Tidak ada masalah · {bersih.length} pemeriksaan</div>
                {bersih.map(t => {
                  const terbuka = Boolean(buka[t.id]);
                  return (
                    <div key={t.id} className="ap-pm-baris">
                      <button type="button" className="ap-pm-baris-kepala" aria-expanded={terbuka}
                        onClick={() => setBuka(p => ({ ...p, [t.id]: !p[t.id] }))}>
                        <span className="ap-pm-ikon green">{IKON.aman}</span>
                        <span className="ap-pm-judul">{t.judul}</span>
                        <span className="ap-badge badge-green">{t.jumlah}</span>
                        {terbuka ? <ChevronDown size={13}/> : <ChevronRight size={13}/>}
                      </button>
                      {terbuka && <div className="ap-pm-baris-isi"><IsiTemuan t={t} onKeAkses={onKeAkses} onKeTab={onKeTab}/></div>}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

const GOLONGAN = [
  { kunci: 'sistem', judul: 'Kesehatan sistem' },
  { kunci: 'akses',  judul: 'Akun & akses' },
] as const;

const LABEL_TAB: Record<string, string> = {
  'tugas-terjadwal': 'Buka Tugas terjadwal',
  'drive-backup':    'Buka Drive & Backup',
  'security-status': 'Buka Status',
};

type PropsTemuan = { t: Temuan; onKeAkses: (id: number) => void; onKeTab: (tab: string) => void };

function KartuTemuan({ t, onKeAkses, onKeTab }: PropsTemuan) {
  return (
    <div className={`ap-card ap-pm ${t.keparahan}`}>
      <div className="ap-pm-atas">
        <span className={`ap-pm-ikon ${KELAS[t.keparahan]}`}>{IKON[t.keparahan]}</span>
        <div className="ap-pm-judul">{t.judul}</div>
        <span className={`ap-badge ${t.keparahan==='merah'?'badge-red':t.keparahan==='kuning'?'badge-yellow':'badge-green'}`}>
          {t.jumlah}
        </span>
      </div>
      <IsiTemuan t={t} onKeAkses={onKeAkses} onKeTab={onKeTab}/>
    </div>
  );
}

/** Isi sebuah temuan — SATU susunan untuk kartu (perlu dilihat) dan baris yang dibuka (bersih). */
function IsiTemuan({ t, onKeAkses, onKeTab }: PropsTemuan) {
  return (
    <>
      <div className="ap-pm-ringkas">{t.ringkas}</div>
      {t.contoh.length > 0 && (
        <ul className="ap-pm-contoh">
          {t.contoh.map((c,i)=><li key={i}>{c}</li>)}
        </ul>
      )}
      {t.keparahan !== 'aman' && t.tindakan && <div className="ap-pm-tindakan">{t.tindakan}</div>}
      {t.jumlah > 0 && t.orang && t.orang.length > 0 && (
        <div className="ap-row" style={{gap:6,flexWrap:'wrap',marginTop:8}}>
          {t.orang.map(o => (
            <PrimaButton key={o.id} variant="ghost" size="sm" onClick={() => onKeAkses(o.id)}>
              Buka {o.username}
            </PrimaButton>
          ))}
        </div>
      )}
      {t.keparahan !== 'aman' && t.keTab && LABEL_TAB[t.keTab] && (
        <div className="ap-row" style={{marginTop:8}}>
          <PrimaButton variant="ghost" size="sm" onClick={() => onKeTab(t.keTab!)}>{LABEL_TAB[t.keTab]}</PrimaButton>
        </div>
      )}
    </>
  );
}
