'use client';
// Impor KIB (docs/konsep/bba/CONCEPT-bba-buku-aset.md §7.1): pilih berkas → pratinjau (server membaca &
// membandingkan, tanpa menulis) → Simpan mengunggah berkas yang SAMA sekali lagi; server membaca
// ulang lalu menulis dalam satu transaksi. Baris tidak pernah dikirim dari layar — hanya pilihan
// pasangan "nomornya berubah" (§23.1), yang dinilai ulang server dari daftar calonnya sendiri — dan
// pilihan Tambahkan / Perbarui (§24.1). Menimpa catatan yang ada butuh cadangan (§24.2); server yang menolak tanpanya.
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { X, Upload, Download } from 'lucide-react';
import { PILIHAN_IMPOR_BAWAAN, type PilihanImpor } from '@/lib/bba/aset';
import { unduhCadangan, cekCadangan } from './unduh-cadangan';
import PrimaButton from '@/components/ui/PrimaButton';
import { NAMA_GOLONGAN, type Golongan } from '@/lib/bba/kib';
import type { RingkasImpor, HasilSimpanImpor } from '@/lib/data/bba-aset';
import type { KopBaca, LembarBaca } from '@/lib/bba/kib-baca';
import type { WarnaBba } from './BbaShell';

const MONO = "'JetBrains Mono', ui-monospace, monospace";

type Pratinjau = { lembar: LembarBaca[]; peringatan: string[]; kop: KopBaca | null; jumlah: number; rencana: RingkasImpor };
type Tolak = { message: string; code?: string; masalah?: string[]; peringatan?: string[] };
type Pasangan = { aset_id: number; kunci: string };

async function kirim(berkas: File, step: 'pratinjau' | 'simpan', pasangan: Pasangan[] = [], pilihan?: PilihanImpor): Promise<{ ok: true; isi: Record<string, unknown> } | { ok: false; isi: Tolak }> {
  const fd = new FormData();
  fd.append('file', berkas);
  if (pasangan.length) fd.append('pasangan', JSON.stringify(pasangan));
  if (pilihan) { fd.append('tambah', pilihan.tambah ? '1' : '0'); fd.append('perbarui', pilihan.perbarui ? '1' : '0'); }
  try {
    const res = await fetch(`/api/buku-besar-aset/aset/impor?step=${step}`, { method: 'POST', body: fd });
    let isi: Record<string, unknown> = {};
    try { isi = await res.json(); } catch { isi = { message: `Server menjawab ${res.status}` }; }
    return res.ok && isi.ok ? { ok: true, isi } : { ok: false, isi: isi as Tolak };
  } catch {
    return { ok: false, isi: { message: 'Tidak bisa menghubungi server. Periksa jaringan, lalu coba lagi.' } };
  }
}

export default function ModalImporKib({ c, onTutup, onTersimpan }: { c: WarnaBba; onTutup: () => void; onTersimpan: () => void }) {
  const [berkas, setBerkas] = useState<File | null>(null);
  const [pratinjau, setPratinjau] = useState<Pratinjau | null>(null);
  const [tolak, setTolak] = useState<Tolak | null>(null);
  const [sibuk, setSibuk] = useState<'' | 'baca' | 'simpan'>('');
  /** aset_id → kunci register berkas yang dipasangkan (§23.1); tidak ada = "bukan, biarkan". */
  const [pilihan, setPilihan] = useState<Record<number, string>>({});
  const pilih = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<PilihanImpor>(PILIHAN_IMPOR_BAWAAN);
  /** Cadangan terakhir orang ini masih cocok dengan isi buku — server yang menentukan, ini cerminnya. */
  const [cadangan, setCadangan] = useState(false);
  const [mengunduh, setMengunduh] = useState(false);
  useEffect(() => { void cekCadangan().then(setCadangan); }, []);

  async function ambilCadangan() {
    setMengunduh(true);
    try {
      const r = await unduhCadangan();
      if (!r.ok) { toast.error(r.message); return; }
      setCadangan(true);
      toast.success(`Cadangan terunduh: ${r.nama}`);
    } finally { setMengunduh(false); }
  }

  async function baca(f: File) {
    setBerkas(f); setPratinjau(null); setTolak(null); setPilihan({}); setSibuk('baca');
    try {
      const r = await kirim(f, 'pratinjau');
      if (r.ok) setPratinjau(r.isi as unknown as Pratinjau); else setTolak(r.isi);
    } finally { setSibuk(''); }
  }

  async function simpan() {
    if (!berkas) return;
    setSibuk('simpan');
    let basi = false;
    try {
      const pasangan = mode.perbarui ? Object.entries(pilihan).filter(([, k]) => k).map(([id, kunci]) => ({ aset_id: Number(id), kunci })) : [];
      const r = await kirim(berkas, 'simpan', pasangan, mode);
      if (!r.ok) {
        toast.error(r.isi.message || 'Gagal menyimpan');
        if (r.isi.code === 'CADANGAN_WAJIB' || r.isi.code === 'CADANGAN_BASI') { setCadangan(false); return; }
        if (r.isi.code === 'PRATINJAU_BASI') { basi = true; return; }
        setTolak(r.isi); setPratinjau(null); return;
      }
      const t = (r.isi as { tersimpan: HasilSimpanImpor }).tersimpan;
      toast.success(`Impor selesai — ${t.baru} baru${t.cocok ? `, ${t.cocok} mengisi barang yang belum teregister` : ''}${t.dipasangkan ? `, ${t.dipasangkan} dipasangkan dengan nomor barunya` : ''}, ${t.berubah} diperbarui, ${t.sama} sama${t.ditahan ? `, ${t.ditahan} ditahan` : ''}${t.dilewati ? `, ${t.dilewati} dilewati` : ''}`);
      onTersimpan();
    } finally {
      setSibuk('');
      if (basi) void baca(berkas);
    }
  }

  const th: React.CSSProperties = { padding: '6px 8px', fontSize: 11, color: c.sub, textAlign: 'right', borderBottom: `1px solid ${c.border}`, whiteSpace: 'nowrap' };
  const td: React.CSSProperties = { padding: '6px 8px', fontSize: 12, borderBottom: `1px solid ${c.border}`, fontFamily: MONO, textAlign: 'right' };
  const p = pratinjau?.rencana;
  /** Angka yang tidak ditulis karena pilihannya dicoret, bukan disembunyikan — orang tetap tahu isinya ada di berkas. */
  const angka = (n: number, ditulis: boolean, warna: string) => (
    <td style={{ ...td, color: !n ? undefined : ditulis ? warna : c.sub, textDecoration: n && !ditulis ? 'line-through' : undefined }}>{n}</td>
  );
  const dipakai = useMemo(() => new Set(Object.values(pilihan).filter(Boolean)), [pilihan]);
  const jumlah = (k: 'baru' | 'baruCalon' | 'cocok' | 'berubah') => p?.perGolongan.reduce((s, g) => s + g[k], 0) ?? 0;
  // Cermin `rencanaTulis` (lib/bba/aset.ts): tanpa Perbarui, register baru yang mungkin milik catatan lama ditahan.
  // Register yang dipasangkan berhenti jadi "baru" (atau berhenti mengisi barang diterima) — kalau tidak, ia terhitung dua kali.
  const asalPasangan = useMemo(() => {
    const mengisi = new Map(p?.calon.flatMap(x => x.pilihan.map(b => [b.kunci, b.mengisi] as const)) ?? []);
    let baru = 0, cocok = 0;
    for (const k of dipakai) { if (mengisi.get(k)) cocok++; else baru++; }
    return { baru, cocok };
  }, [p, dipakai]);
  const nTambah = mode.tambah ? jumlah('baru') - (mode.perbarui ? asalPasangan.baru : jumlah('baruCalon')) : 0;
  const nPerbarui = mode.perbarui ? jumlah('cocok') - asalPasangan.cocok + jumlah('berubah') + dipakai.size : 0;
  const nDitahan = mode.tambah && !mode.perbarui ? jumlah('baruCalon') + jumlah('cocok') : 0;
  const adaPerubahan = nTambah + nPerbarui > 0;
  const butuhCadangan = nPerbarui > 0;
  const alasanMati = !pratinjau ? undefined
    : !mode.tambah && !mode.perbarui ? 'Centang Tambahkan, Perbarui, atau keduanya'
    : !adaPerubahan ? 'Tidak ada yang ditulis dengan pilihan ini'
    : butuhCadangan && !cadangan ? 'Unduh cadangan Excel dulu — Perbarui menimpa catatan yang sudah ada'
    : undefined;
  const nPasti = p?.calon.filter(x => x.pasti && !pilihan[x.aset_id]).length ?? 0;
  const pasangkanPasti = () => setPilihan(s => {
    const baru = { ...s };
    const terpakai = new Set(Object.values(baru).filter(Boolean));
    for (const x of p?.calon ?? []) {
      const k = x.pilihan[0]?.kunci;
      if (x.pasti && k && !baru[x.aset_id] && !terpakai.has(k)) { baru[x.aset_id] = k; terpakai.add(k); }
    }
    return baru;
  });

  return (
    <div onClick={() => sibuk !== 'simpan' && onTutup()} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: c.card, color: c.text, border: `1px solid ${c.border}`, borderRadius: 14, width: 'min(760px, 96vw)', maxHeight: '90vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', padding: '12px 16px', borderBottom: `1px solid ${c.border}` }}>
          <div style={{ flex: 1, fontSize: 15, fontWeight: 700 }}>Impor KIB dari sistem aset provinsi</div>
          <button type="button" aria-label="Tutup" onClick={onTutup} disabled={sibuk === 'simpan'} style={{ background: 'none', border: 'none', color: c.text, cursor: 'pointer', padding: 4, display: 'flex' }}><X size={18} /></button>
        </div>
        <div style={{ padding: 16, overflow: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 12, fontSize: 12.5 }}>
          <div style={{ color: c.sub, lineHeight: 1.6 }}>
            Unggah berkas ekspor KIB (.xlsx, lembar KIBA … KIBF). PRIMA membaca kolomnya dari judul, mencocokkan aset lewat kode barang + register,
            lalu menampilkan apa yang akan berubah <b style={{ color: c.text }}>sebelum</b> menyimpan. Nama sehari-hari, ruangan, dan kondisi yang sudah dicek di PRIMA tidak ditimpa;
            register yang tidak ada di berkas hanya dilaporkan, tidak dihapus.
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <PrimaButton variant="purple" onClick={() => pilih.current?.click()} disabled={!!sibuk}><Upload size={14} style={{ marginRight: 5, verticalAlign: -2 }} />{berkas ? 'Ganti berkas' : 'Pilih berkas'}</PrimaButton>
            {berkas && <span style={{ fontFamily: MONO, fontSize: 12 }}>{berkas.name}</span>}
            {sibuk === 'baca' && <span style={{ color: c.sub }}>Membaca berkas…</span>}
            <input ref={pilih} type="file" accept=".xlsx" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void baca(f); }} />
          </div>

          {tolak && (
            <div style={{ border: '1px solid rgba(226,75,74,.5)', background: 'rgba(226,75,74,.08)', borderRadius: 10, padding: '10px 12px' }}>
              <b style={{ color: '#E24B4A' }}>{tolak.message}</b>
              {tolak.masalah?.length ? <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{tolak.masalah.map((m, i) => <li key={i}>{m}</li>)}</ul> : null}
              <div style={{ color: c.sub, marginTop: 6 }}>Tidak ada yang disimpan. Betulkan berkasnya, lalu pilih lagi.</div>
            </div>
          )}

          {pratinjau && p && (<>
            <div style={{ color: c.sub }}>
              Terbaca <b style={{ color: c.text, fontFamily: MONO }}>{pratinjau.jumlah.toLocaleString('id-ID')}</b> register dari lembar {pratinjau.lembar.map(l => `${l.nama} (${l.jumlah})`).join(', ')}
              {pratinjau.kop?.satuan_kerja ? <> · satuan kerja <b style={{ color: c.text }}>{pratinjau.kop.satuan_kerja}</b></> : null}.
            </div>
            <div style={{ border: `1px solid ${c.border}`, borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <b>Yang dikerjakan impor ini</b>
              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
                <input type="checkbox" checked={mode.tambah} disabled={!!sibuk} onChange={e => setMode(m => ({ ...m, tambah: e.target.checked }))} style={{ marginTop: 2 }} />
                <span><b>Tambahkan register baru</b> <span style={{ color: c.sub }}>— register yang belum ada di PRIMA masuk sebagai aset baru.</span></span>
              </label>
              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
                <input type="checkbox" checked={mode.perbarui} disabled={!!sibuk} onChange={e => setMode(m => ({ ...m, perbarui: e.target.checked }))} style={{ marginTop: 2 }} />
                <span><b>Perbarui register yang sudah ada</b> <span style={{ color: c.sub }}>— kolom KIB catatan yang sama ditimpa isi berkas, barang diterima mendapat nomornya, dan nomor yang berubah bisa dipasangkan. Wajib mengunduh cadangan dulu.</span></span>
              </label>
              <div style={{ color: c.sub }}>
                Dengan pilihan ini: <b style={{ color: c.text, fontFamily: MONO }}>{nTambah.toLocaleString('id-ID')}</b> ditambahkan, <b style={{ color: c.text, fontFamily: MONO }}>{nPerbarui.toLocaleString('id-ID')}</b> diperbarui
                {nDitahan > 0 && <>, <b style={{ color: '#BA7517', fontFamily: MONO }}>{nDitahan.toLocaleString('id-ID')}</b> ditahan</>}.
              </div>
              {nDitahan > 0 && (
                <div style={{ color: '#BA7517' }}>
                  {nDitahan.toLocaleString('id-ID')} register baru ditahan: mungkin milik catatan yang sudah ada (barang diterima yang belum bernomor, atau nomor yang berubah).
                  Dimasukkan begitu saja, barang yang sama tercatat dua kali. Centang Perbarui untuk memutuskannya.
                </div>
              )}
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', border: `1px solid ${c.border}`, borderRadius: 10 }}>
              <thead><tr>
                <th style={{ ...th, textAlign: 'left' }}>Golongan</th><th style={th}>Baru</th><th style={th}>Mengisi belum teregister</th><th style={th}>Diperbarui</th><th style={th}>Sama</th>
                <th style={th}>Tak ada di berkas</th><th style={th}>Sudah dihapus di PRIMA</th>
              </tr></thead>
              <tbody>{p.perGolongan.map(g => (
                <tr key={g.golongan}>
                  <td style={{ ...td, textAlign: 'left', fontFamily: 'inherit' }}>KIB {g.golongan} · {NAMA_GOLONGAN[g.golongan as Golongan]}</td>
                  {angka(mode.tambah ? g.baru - (mode.perbarui ? 0 : g.baruCalon) : g.baru, mode.tambah, '#1D9E75')}
                  {angka(g.cocok, mode.perbarui, '#1D9E75')}
                  {angka(g.berubah, mode.perbarui, '#EF9F27')}
                  <td style={td}>{g.sama}</td>
                  <td style={{ ...td, color: g.tidakDiBerkas ? '#BA7517' : undefined }}>{g.tidakDiBerkas}</td>
                  <td style={td}>{g.dihapusDiPrima}</td>
                </tr>
              ))}</tbody>
            </table>
            {mode.perbarui && p.calon.length > 0 && (
              <div style={{ border: '1px solid rgba(186,117,23,.45)', background: 'rgba(186,117,23,.08)', borderRadius: 10, padding: '8px 12px', lineHeight: 1.5 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <b style={{ color: '#BA7517', flex: '1 1 220px' }}>Mungkin aset yang sama, nomornya berubah ({p.calon.length}{p.calonTerpotong ? '+' : ''})</b>
                  {nPasti > 0 && <PrimaButton variant="ghost" size="sm" onClick={pasangkanPasti}
                    data-tooltip="Yang calonnya tepat satu dan register itu bukan calon catatan lain">Pasangkan semua yang pasti ({nPasti})</PrimaButton>}
                </div>
                <div style={{ color: c.sub }}>
                  Tercatat di PRIMA tapi tidak ada di berkas, sementara berkas membawa register baru sejenis (golongan, tahun, harga — dan nama resmi untuk aset dari berkas).
                  Kalau provinsi mengganti nomornya, atau register isian PRIMA salah ketik, <b style={{ color: c.text }}>pasangkan</b>: catatan PRIMA mendapat nomor baru,
                  ruangan, kondisi, dan riwayatnya tetap. Kalau dibiarkan, nomor itu masuk sebagai aset baru dan barang yang sama tercatat dua kali.
                  Berkasnya ekspor sebagian? Register yang tidak ada di berkas belum tentu berganti nomor — pasangkan hanya yang memang sama.
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                  {p.calon.map(x => (
                    <div key={x.aset_id} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ flex: '1 1 240px', minWidth: 0 }}>
                        {x.nama}{x.ruangan ? <span style={{ color: c.sub }}> · {x.ruangan}</span> : null}
                        <span style={{ fontFamily: MONO, color: c.sub }}> · PRIMA {x.register ?? '—'}{x.tahun ? ` · ${x.tahun}` : ''}{x.dariBerkas ? '' : ' · isian PRIMA'}</span>
                      </span>
                      <select aria-label={`Register berkas untuk ${x.nama}`} value={pilihan[x.aset_id] ?? ''}
                        onChange={e => { const v = e.target.value; setPilihan(s => ({ ...s, [x.aset_id]: v })); }}
                        style={{ border: `1px solid ${c.border}`, borderRadius: 6, padding: '4px 6px', fontSize: 12, fontFamily: MONO, color: c.text, background: c.input, maxWidth: '100%' }}>
                        <option value="">— bukan, biarkan —</option>
                        {x.pilihan.map(b => (
                          <option key={b.kunci} value={b.kunci} disabled={dipakai.has(b.kunci) && pilihan[x.aset_id] !== b.kunci}>
                            berkas {b.register ?? b.nama_resmi}{b.mengisi ? ` · tadinya mengisi ${b.mengisi}` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                {dipakai.size > 0 && <div style={{ marginTop: 6, color: '#1D9E75' }}>{dipakai.size} dipasangkan — nomornya pindah ke catatan PRIMA, tidak jadi aset baru.</div>}
                {p.calonTerpotong && <div style={{ marginTop: 4, color: c.sub }}>Daftarnya dipotong — impor per golongan supaya calonnya lebih sedikit.</div>}
              </div>
            )}
            {p.contohCocok.length > 0 && (
              <details open>
                <summary style={{ cursor: 'pointer' }}>Barang diterima yang mendapat register dari berkas ({p.contohCocok.length}{p.contohCocok.length === 20 ? '+' : ''}) — dicocokkan lewat golongan, tahun perolehan, dan harga; periksa ruangannya</summary>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{p.contohCocok.map((x, i) => <li key={i}>{x.nama}{x.ruangan ? <span style={{ color: c.sub }}> · {x.ruangan}</span> : null} <span style={{ fontFamily: MONO, color: c.sub }}>→ {x.register ?? ''}{x.tahun ? ` · ${x.tahun}` : ''}</span></li>)}</ul>
              </details>
            )}
            {p.contohBerubah.length > 0 && (
              <details>
                <summary style={{ cursor: 'pointer' }}>Yang diperbarui ({p.contohBerubah.length}{p.contohBerubah.length === 50 ? '+' : ''})</summary>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{p.contohBerubah.map((x, i) => <li key={i}>{x.nama} <span style={{ fontFamily: MONO, color: c.sub }}>{x.register ?? ''}</span> — {x.kolom.join(', ')}</li>)}</ul>
              </details>
            )}
            {p.contohTidakDiBerkas.length > 0 && (
              <details>
                <summary style={{ cursor: 'pointer', color: '#BA7517' }}>Tercatat di PRIMA tapi tidak ada di berkas — mungkin sudah dihapus di provinsi, nomornya berubah, atau berkasnya ekspor sebagian</summary>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{p.contohTidakDiBerkas.map((x, i) => <li key={i}>{x.nama} <span style={{ fontFamily: MONO, color: c.sub }}>{x.register ?? ''}{x.tahun ? ` · ${x.tahun}` : ''}</span></li>)}</ul>
              </details>
            )}
            {pratinjau.peringatan.length > 0 && (
              <div style={{ border: '1px solid rgba(186,117,23,.45)', background: 'rgba(186,117,23,.08)', borderRadius: 10, padding: '8px 12px' }}>
                <b style={{ color: '#BA7517' }}>Catatan pembacaan</b>
                <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{pratinjau.peringatan.map((m, i) => <li key={i}>{m}</li>)}</ul>
              </div>
            )}
          </>)}
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', padding: '10px 16px', borderTop: `1px solid ${c.border}`, flexWrap: 'wrap' }}>
          <PrimaButton variant="ghost" onClick={onTutup} disabled={sibuk === 'simpan'}>Batal</PrimaButton>
          {pratinjau && butuhCadangan && (
            <PrimaButton variant={cadangan ? 'ghost' : 'success'} onClick={() => void ambilCadangan()} disabled={mengunduh || !!sibuk}
              data-tooltip="Excel seluruh Buku Aset: lembar KIB bisa diimpor balik, lembar Isian PRIMA untuk diisi ulang tangan">
              <Download size={14} style={{ marginRight: 5, verticalAlign: -2 }} />{mengunduh ? 'Menyusun cadangan…' : cadangan ? 'Unduh cadangan lagi' : 'Unduh cadangan Excel'}
            </PrimaButton>
          )}
          <PrimaButton menulis variant="primary" onClick={() => void simpan()} disabled={!pratinjau || !!alasanMati || !!sibuk} data-tooltip={alasanMati}>
            {sibuk === 'simpan' ? 'Menyimpan…' : 'Simpan impor'}
          </PrimaButton>
        </div>
      </div>
    </div>
  );
}
