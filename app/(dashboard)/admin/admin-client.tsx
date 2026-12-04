'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Monitor, Shield, Activity, Users,
  Radio, Search, Mail,
  Power, ShieldCheck, MessageSquareWarning, ListChecks, Menu, Stethoscope,
  ClipboardCheck, Wrench, HardDrive, Timer,
} from 'lucide-react';
import { ROLE_LABELS } from '@/lib/constants';
import ThemeToggle from '@/components/ui/ThemeToggle';
// U1: lencana profil bersama — Menu aplikasi, Ganti Password, Keluar, ketiganya bertanya dulu
// (`bolehTinggalkanHalaman`). Menu pengguna buatan sendiri yang dulu di sini memindah ke /menu
// TANPA bertanya, padahal Pusat Akses memasang pengingat belum-tersimpan.
import UserBadge from '@/components/ui/UserBadge';
import type { Role } from '@/types';
import { PromotionRequestsPanel } from './_panels/PromotionRequestsPanel';
import { RimaFeedbackPanel } from './_panels/RimaFeedbackPanel';
import { MenuAccessRoleTab } from './_panels/MenuAccessPanel';
import { TabSessions } from './_panels/TabSessions';
import { TabAppControl } from './_panels/TabAppControl';
import { TabInsiden } from './_panels/TabInsiden';
import { TabPusatAkses } from './_panels/TabPusatAkses';
import { TabTinjauan } from './_panels/TabTinjauan';
import { TabSecurityStatus } from './_panels/TabSecurityStatus';
import { TabBroadcast } from './_panels/TabBroadcast';
import { TabAuditTrail } from './_panels/TabAuditTrail';
import { TabEmailNotif } from './_panels/TabEmailNotif';
import { TabPemeriksaan } from './_panels/TabPemeriksaan';
import { TabPemeliharaan } from './_panels/TabPemeliharaan';
import { TabDriveBackup } from './_panels/TabDriveBackup';
import { TabTugasTerjadwal } from './_panels/TabTugasTerjadwal';
import { fetchJson } from '@/lib/shared/api';
import { useKabarInsiden, useMerahSistem } from '@/lib/shared/kabar-sa';
import type { Temuan } from '@/lib/admin/pemeriksaan';
// Berkas DAUN — tipe saja, tapi jalurnya tetap penting: lapisan servernya menyeret
// mysql2 ke bundel peramban lewat satu impor NILAI (preseden Tahap 5).
import type { BarisAntrean } from '@/lib/admin/permintaan-baris';
import './admin.css';

interface Props { userId: number; username: string; role: Role; sessionId: string; themePreference: 'dark' | 'light'; }

type Tab = 'sessions'|'app-control'|'insiden'|'pusat-akses'|'menu-access'|'security-status'|'broadcast'|'audit-trail'|'email-notif'|'promotion'|'rima-feedback'|'pemeriksaan'|'tinjauan'|'pemeliharaan'|'drive-backup'|'tugas-terjadwal';



export default function AdminClient({ userId, username, role, sessionId, themePreference }: Props) {
  void userId;
  const isSA      = role === 'SUPER_ADMIN';
  const [tab, setTab]           = useState<Tab>('pusat-akses');
  // Siapa yang sedang dibuka di Pusat Akses. Dipegang di SINI, bukan di dalam tabnya,
  // karena tombol ATUR di layar Tinjauan memindahkan orangnya ke sana — dan prop yang
  // disalin ke state lokal lewat efek berarti dua salinan satu fakta plus satu efek
  // yang harus menjaganya tetap sama.
  const [pilihOrang, setPilihOrang] = useState<number | null>(null);
  // Hanya berarti di bawah 720px, tempat rel berubah jadi laci. Di lebar lain kelasnya
  // tidak dipakai CSS mana pun, jadi tidak perlu dijaga per ukuran layar.
  const [railOpen, setRail]     = useState(false);
  const [currentTheme, setCurrentTheme] = useState<'dark' | 'light'>(themePreference);
  // Pintasan "Pemeliharaan" dari tab Insiden membawa pesan yang sudah terisi (§6.4).
  const [pesanPemeliharaan, setPesanPemeliharaan] = useState<string | undefined>(undefined);
  const [alasanBeku, setAlasanBeku] = useState<string | undefined>(undefined);
  // §5.3 — dugaan Penjaga berstatus BARU, dari tanya 30 detik yang sama dengan lencana Kesehatan Sistem.
  const kabarInsiden = useKabarInsiden();

  // P10 — datanya dipegang di sini, bukan di dalam tabnya, karena lencana angka di rel
  // harus menyala tanpa tabnya pernah dibuka. Itu seluruh alasan §16.3 memindahkan
  // tab mendatar jadi rel: sesuatu yang menunggu tidak boleh cuma diketahui oleh yang
  // kebetulan mengklik.
  const [temuan, setTemuan]     = useState<Temuan[]>([]);
  const [pmLoad, setPmLoad]     = useState(false);
  const [pmJam, setPmJam]       = useState('');
  const [pmErr, setPmErr]       = useState('');

  const muatPemeriksaan = useCallback(async () => {
    setPmLoad(true); setPmErr('');
    const j = await fetchJson('/api/admin/pemeriksaan') as { ok: boolean; data?: Temuan[]; message?: string };
    setPmLoad(false);
    if (j.ok && j.data) {
      setTemuan(j.data);
      // Jam distempel saat balasan tiba, bukan saat tombol ditekan — ia menyatakan
      // "angka ini dari jam berapa", bukan "saya menekan jam berapa".
      setPmJam(new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}));
    } else {
      setPmErr(j.message ?? 'Gagal memuat pemeriksaan.');
    }
  }, []);

  // Pemuatan awal. `muatPemeriksaan` menyalakan penanda sibuk sebelum `await` — dan itu
  // memang yang dibutuhkan tombol Periksa Ulang yang memanggil fungsi yang sama. Pola
  // muat-awal yang sama dipakai seluruh panel di folder ini.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (isSA) void muatPemeriksaan(); }, [isSA, muatPemeriksaan]);

  const perluDilihat = temuan.filter(t => t.keparahan !== 'aman').length;
  const adaMerah = temuan.some(t => t.keparahan === 'merah');

  // §5.3 — tanya 30 detik PenjagaPemeliharaan membawa jumlah merah Kesehatan Sistem. Kalau berbeda dengan daftar yang
  // sedang dipegang, daftar dimuat ulang: lencana rel tidak boleh tertinggal dari kenyataan sampai orang menekan Periksa.
  const merahSistem = useMerahSistem();
  const merahDipegang = temuan.filter(t => t.golongan === 'sistem' && t.keparahan === 'merah').length;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- kabar dari luar (tanya 30 detik) memicu pemuatan, pola muat-awal panel ini
    if (isSA && merahSistem !== null && !pmLoad && pmJam && merahSistem !== merahDipegang) void muatPemeriksaan();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hanya saat kabar berubah, bukan tiap kali daftar dimuat
  }, [merahSistem]);

  // P4 — antrean permintaan akses. Dipegang di sini karena alasan yang persis sama
  // dengan `temuan`: lencana angkanya harus menyala tanpa tab Pusat Akses pernah
  // dibuka. Permintaan yang cuma terlihat oleh yang kebetulan mengklik adalah
  // permintaan yang tetap dikejar lewat WhatsApp.
  const [antrean, setAntrean] = useState<BarisAntrean[]>([]);
  const muatAntrean = useCallback(async () => {
    const j = await fetchJson('/api/admin/permintaan-akses') as { ok: boolean; data?: BarisAntrean[] };
    if (j.ok && j.data) setAntrean(j.data);
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (isSA) void muatAntrean(); }, [isSA, muatAntrean]);

  // Apply theme dari DB ke <html> + sync cookie. Selaras menu-client.tsx —
  // cegah Admin Panel pakai cookie stale (mis. light) saat DB preference dark.
  useEffect(() => {
    if (themePreference === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    document.cookie = `prima_theme=${themePreference};path=/;max-age=31536000;SameSite=Lax`;
  }, [themePreference]);

  // Escape menutup laci. Ia menutupi seluruh layar di lebar ponsel, jadi tanpa ini
  // satu-satunya jalan keluar adalah menemukan tirainya — preseden yang sama dengan
  // modal Riwayat Simpan BLUD, yang juga baru ketahuan waktu dicoba, bukan dibaca.
  useEffect(() => {
    if (!railOpen) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setRail(false); };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [railOpen]);

  const roleLabel = ROLE_LABELS[role] ?? role;

  /**
   * Tahap 5 langkah 7 (§17.4) — tab USER MANAGEMENT DIMATIKAN di commit yang sama
   * dengan lahirnya Pusat Akses, bukan sebagai pekerjaan susulan. Dua pintu ke
   * pengaturan yang sama berarti dua admin bisa saling menimpa tanpa satu pun 409
   * berbunyi: layar lama menyimpan lewat tiga endpoint terpisah tanpa sidik jari,
   * jadi ia akan menghapus pekerjaan Pusat Akses tanpa suara.
   *
   * Tab AKSES MENU TETAP ADA, berganti nama jadi **Peran**. Ia bukan pintu kedua ke
   * pengaturan yang sama: yang diatur di sana aturan sebuah PERAN (mengenai semua
   * pemegangnya sekaligus), bukan wewenang satu orang. Perkecualian per-ORANG yang
   * dulu dibuka dari tab Pengguna sekarang hidup di dalam Pusat Akses, bersarang di
   * bawah modulnya.
   *
   * R2 — sebelas tujuan yang sama, dikelompokkan empat. Yang berubah cuma WADAH-nya:
   * `id` tiap tujuan tidak disentuh, dan isi tabnya tidak dibuka sama sekali. Kalau
   * ada yang rusak sesudah commit ini, penyebabnya hanya bisa satu hal.
   *
   * Kelompoknya mengikuti maket (§16.3). Ketiga tujuan yang di maket bernama Pusat
   * Akses / Pemeriksaan / Tinjauan sekarang SUDAH ada — lahir berturut-turut di Tahap
   * 5, 4, dan 8. Sampai layarnya benar-benar bisa dibuka, namanya sengaja tidak
   * dipasang di rel: nama untuk layar yang belum ada cuma menjanjikan sesuatu yang
   * tidak bisa ditekan.
   */
  const GRUP: { judul: string; items: { id: Tab; label: string; icon: React.ReactNode; lencana?: number; merah?: boolean }[] }[] = [
    { judul: 'Akun & Akses', items: [
      { id:'pusat-akses',    label:'Pusat Akses', icon:<Users size={15}/>, lencana: antrean.length },
      { id:'menu-access',    label:'Peran',       icon:<ListChecks size={15}/> },
      // W4: dulu "Permintaan" — rancu dengan lencana permintaan akses di Pusat Akses. `id` tetap.
      { id:'promotion',      label:'Promosi Peran', icon:<ShieldCheck size={15}/> },
      ...(isSA ? [{ id:'tinjauan' as Tab, label:'Tinjauan', icon:<ClipboardCheck size={15}/> }] : []),
    ]},
    { judul: 'Aplikasi', items: [
      { id:'app-control',    label:'Sakelar',     icon:<Power size={15}/> },
      ...(isSA ? [{ id:'pemeliharaan' as Tab, label:'Pemeliharaan', icon:<Wrench size={15}/> }] : []),
    ]},
    // §3 Pusat Kendali (Tahap 3): kesehatan mesin dipisah dari keamanan akun.
    { judul: 'Kesehatan Sistem', items: [
      ...(isSA ? [{ id:'pemeriksaan' as Tab, label:'Pemeriksaan', icon:<Stethoscope size={15}/>, lencana: perluDilihat, merah: adaMerah }] : []),
      ...(isSA ? [{ id:'tugas-terjadwal' as Tab, label:'Tugas terjadwal', icon:<Timer size={15}/> }] : []),
      ...(isSA ? [{ id:'drive-backup' as Tab, label:'Drive & Backup', icon:<HardDrive size={15}/> }] : []),
      { id:'security-status',label:'Status',      icon:<Shield size={15}/> },
    ]},
    { judul: 'Keamanan', items: [
      { id:'sessions',       label:'Sesi Aktif',  icon:<Monitor size={15}/> },
      // Tahap 7: Insiden menyerap Monitor — grafik login 24 jamnya jadi kartu di atas daftar dugaan.
      ...(isSA ? [{ id:'insiden' as Tab, label:'Insiden', icon:<Activity size={15}/>, lencana: kabarInsiden?.baru ?? 0, merah: (kabarInsiden?.baruTinggi ?? 0) > 0 }] : []),
      { id:'audit-trail',    label:'Jejak Audit', icon:<Search size={15}/> },
    ]},
    { judul: 'Komunikasi', items: [
      { id:'broadcast',      label:'Broadcast',   icon:<Radio size={15}/> },
      { id:'email-notif',    label:'Email',       icon:<Mail size={15}/> },
      { id:'rima-feedback',  label:'RIMA',        icon:<MessageSquareWarning size={15}/> },
    ]},
  ];

  return (
    <div className="ap-body">
      <header className="ap-top">
        <button
          className="ap-menu-btn"
          type="button"
          aria-label={railOpen ? 'Tutup daftar bagian' : 'Buka daftar bagian'}
          aria-expanded={railOpen}
          onClick={()=>setRail(!railOpen)}
        >
          <Menu size={16}/>
        </button>
        <div className="ap-brand">
          <div className="ap-brand-icon"><Shield size={16}/></div>
          <div className="ap-brand-title">PRIMA · Pusat Kendali</div>
        </div>
        <AdminClock/>
        <div className="ap-top-kanan">
          <ThemeToggle initialTheme={themePreference} onThemeChange={setCurrentTheme} />
          <div className="ap-profil">
            <UserBadge username={username} role={roleLabel.toUpperCase()} isLight={currentTheme === 'light'} />
          </div>
        </div>
      </header>

      <div className="ap-shell">
        {/* Tirai hanya lahir saat laci terbuka — di lebar layar lain `.ap-menu-btn`
            tersembunyi, jadi `railOpen` tidak pernah menyala. */}
        {railOpen && (
          <button className="ap-tirai-rail" type="button" aria-label="Tutup daftar bagian" onClick={()=>setRail(false)}/>
        )}
        <nav className={`ap-rail${railOpen?' buka':''}`} aria-label="Bagian Pusat Kendali">
          {GRUP.map(g => (
            <div key={g.judul}>
              <div className="ap-rg-t">{g.judul}</div>
              <div className="ap-rg">
                {g.items.map(t => (
                  <button
                    key={t.id}
                    className={`ap-ri${tab===t.id?' active':''}`}
                    type="button"
                    aria-current={tab===t.id ? 'page' : undefined}
                    onClick={()=>{setTab(t.id);setRail(false);}}
                  >
                    {t.icon}<span className="ap-lbl">{t.label}</span>
                    {t.lencana ? <span className={`ap-ri-lencana${t.merah ? ' merah' : ''}`}>{t.lencana}</span> : null}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <main className="ap-content">
        {tab === 'sessions'        && <TabSessions     selfSessionId={sessionId} isSA={isSA}/>}
        {tab === 'app-control'     && <TabAppControl   isSA={isSA}/>}
        {tab === 'insiden'         && isSA && (
          <TabInsiden pintasan={{
            keAkses: (id) => { setPilihOrang(id); setTab('pusat-akses'); },
            keSesi: () => setTab('sessions'),
            kePemeliharaan: (pesan) => { setPesanPemeliharaan(pesan); setTab('pemeliharaan'); },
            keHentikanSimpan: (alasan) => { setAlasanBeku(alasan); setTab('pemeliharaan'); },
          }}/>
        )}
        {tab === 'pusat-akses'     && isSA && (
          <TabPusatAkses pilih={pilihOrang} setPilih={setPilihOrang}
            antrean={antrean} muatAntrean={muatAntrean}/>
        )}
        {tab === 'pusat-akses'     && !isSA && <div style={{padding:24,color:'var(--ap-dim)'}}>Hanya Super Admin.</div>}
        {tab === 'menu-access'     && <MenuAccessRoleTab isSA={isSA}/>}
        {tab === 'security-status' && <TabSecurityStatus/>}
        {tab === 'broadcast'       && <TabBroadcast/>}
        {tab === 'pemeliharaan'    && isSA && <TabPemeliharaan keSakelar={()=>setTab('app-control')} pesanAwal={pesanPemeliharaan} alasanBekuAwal={alasanBeku}/>}
        {tab === 'drive-backup'    && isSA && <TabDriveBackup/>}
        {tab === 'tugas-terjadwal' && isSA && <TabTugasTerjadwal/>}
        {tab === 'audit-trail'     && <TabAuditTrail/>}
        {tab === 'email-notif'     && <TabEmailNotif   isSA={isSA}/>}
        {tab === 'promotion'       && isSA && <PromotionRequestsPanel/>}
        {tab === 'promotion'       && !isSA && <div style={{padding:24,color:'var(--ap-dim)'}}>Hanya Super Admin.</div>}
        {tab === 'rima-feedback'   && <RimaFeedbackPanel/>}
        {tab === 'tinjauan'        && isSA && (
          // Tautan ATUR memindahkan orangnya ke Pusat Akses, bukan membuka layar
          // pengaturan kedua di sini: mencabut akses butuh alasan (P9) dan pembersihan
          // izin menu (L69), dan dua salinan aturan itu pasti mulai berbeda.
          <TabTinjauan onKeAkses={(id) => { setPilihOrang(id); setTab('pusat-akses'); }}/>
        )}
        {tab === 'pemeriksaan'     && isSA && (
          <TabPemeriksaan temuan={temuan} loading={pmLoad} jam={pmJam} err={pmErr} onMuat={()=>void muatPemeriksaan()}
            onKeAkses={(id) => { setPilihOrang(id); setTab('pusat-akses'); }}
            onKeTab={(t) => setTab(t as Tab)}/>
        )}
        </main>
      </div>
    </div>
  );
}

function AdminClock() {
  const [t, setT] = useState('');
  useEffect(()=>{
    const tick = ()=>setT(new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}));
    tick(); const id=setInterval(tick,1000); return ()=>clearInterval(id);
  },[]);
  return <div className="ap-clock">{t}</div>;
}

