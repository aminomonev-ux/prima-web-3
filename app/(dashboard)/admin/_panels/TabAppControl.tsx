'use client';
/* eslint-disable react-hooks/set-state-in-effect -- pola muat-awal lama, dipindah apa adanya dari admin-client.tsx */
// app/(dashboard)/admin/_panels/TabAppControl.tsx
//
// Tahap 4 — layar sakelar digambar ulang dari registry.
//
// Dulu ia merender `Object.entries(APP_STATUS_LABELS)` sebagai satu hamparan kartu
// datar: sub-sakelar Realisasi BLUD berdiri sejajar dengan modul induknya, dan tidak
// ada apa pun di layar yang menyatakan bahwa mematikan BLUD ikut mematikannya. Sekarang
// susunannya mengikuti `SAKELAR_INFO` — induk di atas, turunannya menjorok di bawahnya.
//
// Dua hal yang benar-benar baru:
//
//   1. **Lencana Terjaga / Belum terjaga.** Ia menjawab pertanyaan yang selama ini
//      hanya bisa dijawab dengan membaca kode: apakah mematikan sakelar ini menutup
//      sesuatu di server, atau cuma menyembunyikan tombol? T-1 dan T-5 dua-duanya
//      lahir dari pertanyaan itu tidak punya jawaban yang terlihat. Jawabannya
//      DITURUNKAN dari registry — daftar yang sama yang dipakai gate G di CI.
//
//   2. **Pesan & tenggat (P6).** Sakelar tanpa kalimat sama saja dengan menutup pintu
//      tanpa menempel kertas. Yang ditulis di sini muncul di `/maintenance` dan di
//      kartu `/menu` — dan hanya selama sakelarnya memang mati.
import { useState, useEffect, useCallback, useMemo } from 'react';
import { MessageSquare, ShieldCheck, ShieldAlert, Save, X, Lock, Power, Clock } from 'lucide-react';
import { toast } from 'sonner';
import PrimaButton from '@/components/ui/PrimaButton';
import { confirmDialog } from '@/components/ui/ConfirmDialog';
import Tip from '@/components/ui/Tip';
import { fetchJson } from '@/lib/shared/api';
import {
  SAKELAR_INFO, formatSampai, bacaKeadaan, KEADAAN_SAKELAR, KUNCI_GLOBAL, LABEL_KEADAAN,
  SEBAB_TAK_BISA_BEKU, type KeadaanSakelar,
} from '@/lib/registry/apps';
import { type AppStatus } from './_shared';

const PESAN_MAKS = 300;

type Teks = Record<string, string>;
type Draf = { pesan: string; sampai: string };

export function TabAppControl({ isSA }: { isSA:boolean }) {
  const [status, setStatus] = useState<AppStatus>({});
  const [pesan,  setPesan]  = useState<Teks>({});
  const [sampai, setSampai] = useState<Teks>({});
  const [loading, setLoad]  = useState(false);
  // Kunci sakelar yang panel pesannya sedang dibuka, beserta isian yang belum disimpan.
  const [draf, setDraf]     = useState<Record<string, Draf>>({});

  const load = useCallback(async()=>{
    const r = await fetchJson<AppStatus>('/api/admin/app-status');
    const j = r as { ok: boolean; data?: AppStatus; pesan?: Teks; sampai?: Teks };
    if (j.ok && j.data) { setStatus(j.data); setPesan(j.pesan ?? {}); setSampai(j.sampai ?? {}); }
  },[]);

  useEffect(()=>{ load(); },[load]);

  // Sakelar yang TIDAK online DAN belum punya kalimat. Diangkat ke atas karena inilah
  // keadaan yang paling merugikan: orang menemukan pintu tertutup — atau, sejak P5,
  // tombol simpan yang mati — tanpa keterangan apa pun, lalu menelepon.
  //
  // Beku ikut dihitung, dan itu memang benar: modul beku tanpa kalimat justru lebih
  // membingungkan daripada modul mati, sebab layarnya terbuka dan tampak normal.
  const tanpaPesan = useMemo(
    () => SAKELAR_INFO.filter((s) => (status[s.kunci] ?? 'online') !== 'online' && !pesan[s.kunci]),
    [status, pesan],
  );

  // P12 — dibaca sekali, dipakai spanduk di atas DAN keterangan di tiap kartu.
  const globalVal = bacaKeadaan(status[KUNCI_GLOBAL]);

  async function kirim(kunci: string, body: Record<string, string>, kabar: string) {
    setLoad(true);
    const r = await fetchJson('/api/admin/app-status', {
      method: 'POST', body: JSON.stringify({ key: kunci, ...body }),
    });
    setLoad(false);
    // Hasil aksi lewat toast; yang BERTAHAN (lantai peran) tetap spanduk sebaris.
    // Pesan yang menghilang sendiri tidak boleh dipakai menjelaskan kenapa sebuah
    // tombol mati — orangnya akan menatap tombol mati tanpa keterangan.
    if (r.ok) { toast.success(kabar); await load(); }
    else { toast.error((r as { message?: string }).message ?? 'Gagal menyimpan.'); await load(); }
  }

  async function pilihKeadaan(kunci: string, label: string, baru: KeadaanSakelar) {
    if (!isSA) return;
    if (bacaKeadaan(status[kunci]) === baru) return;
    // P12 — gesekan ditaruh di tempat yang memang merusak, dan hanya di situ (aturan
    // 11.4). Satu klik di sini menutup sembilan modul untuk seluruh kantor sekaligus;
    // menyalakannya kembali tidak ditanya apa-apa, karena memulihkan layanan tidak boleh
    // dihalangi dialog.
    if (kunci === KUNCI_GLOBAL && baru !== 'online') {
      const jadi = baru === 'maintenance'
        ? 'Semua modul akan ditutup. Orang yang membukanya akan melihat halaman pemeliharaan.'
        : 'Semua modul masih bisa dibuka dan dicetak, tapi tidak ada yang bisa menyimpan.';
      const lanjut = await confirmDialog({
        title: `${LABEL_KEADAAN[baru]} untuk seluruh aplikasi`,
        message: `${jadi}\n\nAnda tetap bisa masuk sebagai Super Admin, dan Admin Panel tidak ikut ditutup. Sakelar ini selalu bisa dikembalikan dari layar ini.\n\nSesudah ini, tulis keterangannya supaya orang tahu alasannya dan sampai kapan.`,
        confirmLabel: LABEL_KEADAAN[baru],
        variant: baru === 'maintenance' ? 'danger' : 'warning',
      });
      if (!lanjut) return;
    }
    setStatus(p=>({...p,[kunci]:baru}));
    await kirim(kunci, { value: baru }, `${label} → ${LABEL_KEADAAN[baru]}`);
  }

  function bukaDraf(kunci: string) {
    setDraf(p => ({ ...p, [kunci]: { pesan: pesan[kunci] ?? '', sampai: sampai[kunci] ?? '' } }));
  }
  function tutupDraf(kunci: string) {
    setDraf(p => { const n = { ...p }; delete n[kunci]; return n; });
  }
  async function simpanDraf(kunci: string, label: string) {
    const d = draf[kunci];
    if (!d) return;
    await kirim(kunci, { pesan: d.pesan, sampai: d.sampai }, `Pesan pemeliharaan ${label} disimpan`);
    tutupDraf(kunci);
  }

  return (
    <div>
      <div className="ap-section-title">SAKELAR APLIKASI</div>
      {!isSA && <div className="ap-sk-ingat">Hanya Super Admin yang dapat mengubah status aplikasi.</div>}

      {/* Ditulis di layar, bukan cuma di konsep. SUPER_ADMIN menembus ketiga keadaan —
          kalau tidak disebut, orang yang baru saja membekukan modul lalu masih bisa
          menyimpan akan menyimpulkan pembekuannya tidak bekerja. */}
      <div className="ap-sk-ingat">
        <Lock size={14}/>
        <span>
          <b>{LABEL_KEADAAN.readonly}</b>: modul tetap bisa dibuka, dibaca, dan dicetak, tapi tidak
          bisa menyimpan. Cocok untuk tutup buku dan rekonsiliasi. <b>{LABEL_KEADAAN.maintenance}</b>:
          modul ditutup sama sekali. Super Admin tetap bisa masuk dan menyimpan dalam kedua keadaan
          ini, jadi cobalah dengan akun lain untuk memastikannya.
        </span>
      </div>

      {/* P1 (Pusat Kendali): cron sengaja tidak tunduk sakelar — cadangan & salinan Drive
          tetap diinginkan saat modul ditutup. Ditulis supaya tidak disangka ikut berhenti. */}
      <div className="ap-sk-ingat">
        <Clock size={14}/>
        <span>
          Tugas terjadwal (cadangan database, salinan laporan ke Drive, pembersihan data lama) <b>tetap berjalan</b> walau
          modulnya atau seluruh aplikasi dimatikan di sini.
        </span>
      </div>

      {/* Keadaan paling mahal untuk tidak disadari: seisi kantor terkunci sementara
          tiap kartu modul di bawah masih menulis ONLINE. Spanduknya di ATAS, bukan
          mengandalkan orang menggulir sampai menemukan kartunya. */}
      {globalVal !== 'online' && (
        <div className={`ap-sk-global-ingat ${globalVal === 'maintenance' ? 'mati' : 'beku'}`}>
          <Power size={14}/>
          <span>
            {globalVal === 'maintenance'
              ? <><b>Seluruh aplikasi sedang dalam pemeliharaan.</b> Semua modul ditutup untuk semua orang kecuali Super Admin.</>
              : <><b>Seluruh aplikasi sedang dalam mode hanya baca.</b> Semua modul masih bisa dibuka dan dicetak, tapi tidak ada yang bisa menyimpan.</>}
            {' '}Admin Panel tidak ikut. Kalau sudah selesai, kembalikan ke {LABEL_KEADAAN.online} lewat kartu paling atas.
          </span>
        </div>
      )}

      {tanpaPesan.length > 0 && (
        <div className="ap-sk-ingat">
          <MessageSquare size={14}/>
          <span>
            {tanpaPesan.length} sakelar tidak aktif dan belum punya keterangan: {tanpaPesan.map(s=>s.label).join(', ')}.
            Orang yang membukanya hanya melihat modul yang tertutup atau tombol simpan yang mati,
            tanpa tahu alasannya dan sampai kapan.
          </span>
        </div>
      )}

      <div className="ap-sk-grid">
        {SAKELAR_INFO.map(s => {
          const val      = bacaKeadaan(status[s.kunci]);
          const isOnline = val === 'online';
          const indukVal = s.induk ? bacaKeadaan(status[s.induk]) : 'online';
          const isGlobal = s.kunci === KUNCI_GLOBAL;
          // Sakelar global berlaku SEBELUM induk: kalau seluruh aplikasi dimatikan,
          // menyebut "induknya" akan mengirim orang memeriksa sakelar yang sebetulnya
          // masih hidup. Yang ditulis harus sakelar yang benar-benar menahannya.
          const dariAtas = isGlobal ? 'online' : globalVal !== 'online' ? globalVal : indukVal;
          const namaAtas = !isGlobal && globalVal !== 'online' ? 'sakelar seluruh aplikasi' : 'modul induknya';
          const d        = draf[s.kunci];
          const adaTeks  = Boolean(pesan[s.kunci] || sampai[s.kunci]);
          const bolehIsi = isSA && (!isOnline || adaTeks);

          return (
            <div key={s.kunci} className={`ap-card ap-sk${s.induk ? ' anak' : ''}${isGlobal ? ' global' : ''}`}>
              <div className="ap-sk-atas">
                <div className="ap-sk-kiri">
                  <div className="ap-sk-label">{s.label}</div>
                  <div className="ap-row" style={{gap:6}}>
                    <span className={`ap-badge ${val === 'online' ? 'badge-green' : val === 'readonly' ? 'badge-cyan' : 'badge-yellow'}`}>
                      {LABEL_KEADAAN[val]}
                    </span>
{/* Portal, BUKAN `data-tooltip` pseudo. Lencana ini duduk di dalam
                        `.ap-card{overflow:hidden}`, jadi tooltip berupa `::after`
                        miliknya SELALU terpotong tepi kartu — diukur: kalimat 122
                        huruf di atas lencana 80px, di dalam kartu 632px. Yang terlihat
                        cuma potongan tengahnya, tanpa awal maupun akhir kalimat.
                        `Tip` merender ke `document.body` (di luar `.ap-body`, jadi
                        reset Admin Panel tidak menyentuhnya) dan menaruh letaknya lewat
                        `letakTip` yang sadar tepi layar. `title=` tetap dilarang
                        DESIGN-SYSTEM. */}
                    <Tip label={s.sebab}>
                      <span className={`ap-badge ${s.terjaga?'badge-cyan':'badge-red'}`}>
                        {s.terjaga ? <ShieldCheck size={11}/> : <ShieldAlert size={11}/>}
                        {s.terjaga ? 'TERJAGA' : 'BELUM TERJAGA'}
                      </span>
                    </Tip>
                  </div>
                  {!s.terjaga && <div className="ap-sk-sebab">{s.sebab}</div>}
                  {/* Sebab tombol HANYA BACA yang mati ditulis DI LAYAR, bukan cuma
                      digantung di tooltipnya. Tooltip itu tidak pernah bisa muncul:
                      `.ap-sk-seg` juga `overflow:hidden`, dan peramban tidak
                      mengirim peristiwa tetikus ke tombol `disabled` — dua sebab
                      yang masing-masing sudah cukup. Tombol mati wajib menyebut
                      sebabnya (L79c), dan sebab yang tak terbaca sama saja dengan
                      tidak ada. */}
                  {isSA && !s.bisaBeku && <div className="ap-sk-sebab">{SEBAB_TAK_BISA_BEKU}</div>}
                  {/* Sakelar berjenjang: induk mati ikut mematikan, induk beku ikut
                      membekukan — dan kalimatnya harus menyebut yang MANA, kalau tidak
                      orang mengira turunannya masih bisa ditulis. */}
                  {dariAtas !== 'online' && val === 'online' && (
                    <div className="ap-sk-sebab">
                      {dariAtas === 'readonly'
                        ? `Ikut dalam mode hanya baca karena ${namaAtas} sedang hanya baca.`
                        : `Ikut ditutup karena ${namaAtas} sedang dalam pemeliharaan.`}
                    </div>
                  )}
                </div>
                {/* Sakelar tiga keadaan, jadi bukan lagi tuas dua posisi. Tuas yang
                    dipaksa menampung tiga keadaan selalu menyembunyikan yang ketiga di
                    balik klik kedua — dan yang tersembunyi itu justru yang paling sering
                    dibutuhkan. */}
                {isSA && (
                  <div className="ap-sk-seg" role="group" aria-label={`Keadaan ${s.label}`}>
                    {KEADAAN_SAKELAR.map(k => {
                      // Tombol mati WAJIB menyebut sebabnya (L79c). Yang dilarang cuma
                      // BEKU pada sakelar baca — dan kalimatnya sama persis dengan yang
                      // dipulangkan API, supaya keduanya tidak pernah berbeda bunyi.
                      const dilarang = k === 'readonly' && !s.bisaBeku;
                      return (
                        <button key={k} type="button" disabled={loading || dilarang}
                          className={`ap-sk-seg-btn${val === k ? ' aktif' : ''} k-${k}`}
                          data-tooltip={dilarang ? SEBAB_TAK_BISA_BEKU : ''}
                          onClick={()=>pilihKeadaan(s.kunci, s.label, k)}>
                          {LABEL_KEADAAN[k]}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {(adaTeks || !isOnline) && !d && (
                <div className="ap-sk-teks">
                  {pesan[s.kunci]
                    ? <div className="ap-sk-pesan">{pesan[s.kunci]}</div>
                    : <div className="ap-sk-kosong">Belum ada keterangan untuk pemakai.</div>}
                  {formatSampai(sampai[s.kunci] ?? '') && (
                    <div className="ap-sk-sampai">Diperkirakan selesai {formatSampai(sampai[s.kunci] ?? '')}</div>
                  )}
                  {bolehIsi && (
                    <PrimaButton variant="ghost" size="sm" style={{marginTop:8}}
                      iconLeft={<MessageSquare size={12}/>} onClick={()=>bukaDraf(s.kunci)}>
                      {pesan[s.kunci] ? 'UBAH KETERANGAN' : 'TULIS KETERANGAN'}
                    </PrimaButton>
                  )}
                </div>
              )}

              {d && (
                <div className="ap-sk-teks">
                  <textarea
                    className="ap-input ap-sk-area"
                    maxLength={PESAN_MAKS}
                    rows={3}
                    placeholder="Contoh: Perbaikan rumus rekap. Bisa dipakai lagi Senin pagi. Tanya Bagian Program kalau mendesak."
                    value={d.pesan}
                    onChange={e=>setDraf(p=>({...p,[s.kunci]:{...p[s.kunci],pesan:e.target.value}}))}
                  />
                  {/* Fase F Tahap 17 (K2): keterangan pemeliharaan tampil di halaman login. */}
                  <div className="ap-sk-kosong">Keterangan saat pemeliharaan juga tampil di halaman login, jadi bisa dibaca orang yang belum masuk. Jangan tulis hal yang tidak boleh diketahui umum.</div>
                  <div className="ap-sk-baris">
                    <label className="ap-sk-lbl">Perkiraan selesai</label>
                    <input
                      className="ap-input"
                      type="datetime-local"
                      value={d.sampai}
                      onChange={e=>setDraf(p=>({...p,[s.kunci]:{...p[s.kunci],sampai:e.target.value}}))}
                    />
                  </div>
                  <div className="ap-row" style={{marginTop:10}}>
                    <PrimaButton variant="primary" size="sm" iconLeft={<Save size={12}/>}
                      disabled={loading} onClick={()=>simpanDraf(s.kunci, s.label)}>SIMPAN</PrimaButton>
                    <PrimaButton variant="ghost" size="sm" iconLeft={<X size={12}/>}
                      onClick={()=>tutupDraf(s.kunci)}>BATAL</PrimaButton>
                    <span className="ap-sk-hitung">{d.pesan.length}/{PESAN_MAKS}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
