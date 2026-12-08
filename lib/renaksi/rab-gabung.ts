// lib/renaksi/rab-gabung.ts — menggabung isi dokumen RAB saat Simpan ditolak karena versinya basi. MURNI, aman-klien.
// Konsep: docs/konsep/renaksi/CONCEPT-renaksi-rab.md §17.2. Tiga sisi: `asal` = isi saat dokumen dimuat, `saya` =
// isi layar, `mereka` = isi terbaru di server. Baris dicocokkan lewat `uid`, bukan urutan atau isi.
// Hasilnya hanya mengisi layar (L78): yang menulis tetap tombol Simpan, dengan angka kunci muatan terbaru (L77).
import { labelSumber } from '@/lib/renaksi/pagu';
import {
  bakukanBaris, bakukanIsi, bakukanKop, pastikanUid, tulisKoefisien, tulisRupiah,
  type BarisRab, type KopRab,
} from '@/lib/renaksi/rab';
import { tulisDesimal } from '@/lib/shared/desimal';

export interface IsiRab { kop: KopRab; baris: BarisRab[] }
export type PihakRab = 'saya' | 'mereka';
export type PutusanRab = Readonly<Record<string, PihakRab>>;

export interface BentrokRab {
  /** Kunci putusan: `kop:<isian>`, `<uid>:<kolom>`, `<uid>:hapus`. */
  kunci: string;
  jenis: 'kop' | 'kolom' | 'dihapus-mereka' | 'dihapus-saya';
  /** Yang dipersoalkan: "Pagu dokumen", atau uraian barisnya. */
  judul: string;
  /** Kolomnya ("Harga satuan"), atau keterangan hapus. */
  label: string;
  saya: string;
  mereka: string;
}

export interface HasilGabungRab {
  isi: IsiRab;
  /** Yang butuh keputusan; kosong = bisa langsung diterapkan. Yang belum diputuskan memakai `mereka`. */
  bentrok: BentrokRab[];
  ringkas: { dariSaya: number; dariMereka: number; urutanMereka: boolean };
}

type Kolom = 'tipe' | 'tingkat' | 'uraian' | 'rekening_kode' | 'rekening_nama' | 'koefisien' | 'volume' | 'satuan' | 'harga_satuan' | 'keterangan';
const KOLOM: readonly Kolom[] = ['tipe', 'tingkat', 'uraian', 'rekening_kode', 'rekening_nama', 'koefisien', 'volume', 'satuan', 'harga_satuan', 'keterangan'];
const LABEL_KOLOM: Record<Kolom, string> = {
  tipe: 'Jenis baris', tingkat: 'Tingkat kelompok', uraian: 'Uraian', rekening_kode: 'Kode rekening', rekening_nama: 'Nama rekening',
  koefisien: 'Koefisien', volume: 'Volume', satuan: 'Satuan', harga_satuan: 'Harga satuan', keterangan: 'Keterangan',
};
type IsianKop = keyof KopRab;
const ISIAN_KOP: readonly IsianKop[] = ['judul', 'sumber', 'pagu', 'catatan'];
const LABEL_KOP: Record<IsianKop, string> = { judul: 'Sub sub kegiatan', sumber: 'Sumber dana', pagu: 'Pagu dokumen', catatan: 'Catatan' };

const sama = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const samaBaris = (a: BarisRab, b: BarisRab) => KOLOM.every(k => sama(a[k], b[k]));

function tulis(kolom: Kolom, b: BarisRab): string {
  const v = b[kolom];
  if (kolom === 'koefisien') return tulisKoefisien(b.koefisien) || 'tanpa koefisien';
  if (kolom === 'tipe') return v === 'KELOMPOK' ? 'kelompok' : 'rincian';
  if (v == null || v === '') return 'kosong';
  if (kolom === 'harga_satuan') return `Rp ${tulisRupiah(v as number)}`;
  if (kolom === 'volume') return tulisDesimal(v as number, 2);
  return String(v);
}
function tulisKop(k: IsianKop, kop: KopRab): string {
  const v = kop[k];
  if (k === 'sumber') return labelSumber(v as string);
  if (v == null || v === '') return 'kosong';
  return k === 'pagu' ? `Rp ${tulisRupiah(v as number)}` : String(v);
}
const namaBaris = (b: BarisRab) => `${b.tipe === 'KELOMPOK' ? 'Kelompok' : 'Rincian'} "${b.uraian || 'tanpa uraian'}"`;

/** Urutan relatif `uid` bersama di dua daftar sama? */
function urutanSama(a: readonly string[], b: readonly string[], bersama: ReadonlySet<string>): boolean {
  return sama(a.filter(u => bersama.has(u)), b.filter(u => bersama.has(u)));
}

export function gabungRab(asal: IsiRab, saya: IsiRab, mereka: IsiRab, putusan: PutusanRab = {}): HasilGabungRab {
  // Dibakukan per BARIS saja. Tingkat sengaja belum dirapikan di sini: perapian itu turunan dari baris LAIN
  // (menghapus satu kelompok menggeser tingkat kelompok di bawahnya), dan kalau ikut dibandingkan, baris yang tidak
  // disentuh siapa pun terbaca "diubah". Hasil akhirnya yang dirapikan.
  const A = asal.baris.map(bakukanBaris);
  const S = pastikanUid(saya.baris.map(bakukanBaris));
  const M = mereka.baris.map(bakukanBaris);
  const petaA = new Map(A.map(b => [b.uid, b]));
  const petaS = new Map(S.map(b => [b.uid, b]));
  const petaM = new Map(M.map(b => [b.uid, b]));
  const bentrok: BentrokRab[] = [];
  const pilih = (kunci: string): PihakRab => putusan[kunci] ?? 'mereka';
  let dariSaya = 0, dariMereka = 0;

  // ── Kop: tiga sisi per isian ──
  const kA = bakukanKop(asal.kop), kS = bakukanKop(saya.kop), kM = bakukanKop(mereka.kop);
  const kop = { ...kM } as Record<IsianKop, KopRab[IsianKop]>;
  for (const k of ISIAN_KOP) {
    if (sama(kS[k], kA[k]) || sama(kS[k], kM[k])) continue;
    if (sama(kM[k], kA[k])) { kop[k] = kS[k]; continue; }
    const kunci = `kop:${k}`;
    bentrok.push({ kunci, jenis: 'kop', judul: LABEL_KOP[k], label: 'diubah dua orang', saya: tulisKop(k, kS), mereka: tulisKop(k, kM) });
    if (pilih(kunci) === 'saya') kop[k] = kS[k];
  }

  // ── Baris: tiap uid diputuskan isinya (null = tidak ikut) ──
  const hasil = new Map<string, BarisRab>();
  for (const uid of new Set([...petaS.keys(), ...petaM.keys()])) {
    const a = petaA.get(uid), s = petaS.get(uid), m = petaM.get(uid);
    if (s && m) {
      const dasar = a ?? m;
      const baru: BarisRab = { ...m };
      let pakaiSaya = false, pakaiMereka = false;
      for (const k of KOLOM) {
        if (sama(s[k], m[k])) continue;
        if (sama(s[k], dasar[k])) { pakaiMereka = true; continue; }
        if (a && sama(m[k], a[k])) { (baru as unknown as Record<string, unknown>)[k] = s[k]; pakaiSaya = true; continue; }
        // Volume ber-koefisien hanya turunan: yang diputuskan koefisiennya.
        if (k === 'volume' && (s.koefisien || m.koefisien)) continue;
        const kunci = `${uid}:${k}`;
        bentrok.push({ kunci, jenis: 'kolom', judul: namaBaris(m), label: LABEL_KOLOM[k], saya: tulis(k, s), mereka: tulis(k, m) });
        if (pilih(kunci) === 'saya') { (baru as unknown as Record<string, unknown>)[k] = s[k]; pakaiSaya = true; } else pakaiMereka = true;
      }
      hasil.set(uid, baru);
      if (pakaiSaya) dariSaya++;
      if (pakaiMereka) dariMereka++;
    } else if (s && !m) {
      if (!a) { hasil.set(uid, s); dariSaya++; continue; }           // baris baru saya
      if (samaBaris(s, a)) { dariMereka++; continue; }                 // mereka menghapus, saya tidak menyentuh
      const kunci = `${uid}:hapus`;
      bentrok.push({ kunci, jenis: 'dihapus-mereka', judul: namaBaris(s), label: 'Anda mengubahnya, tetapi sudah dihapus di versi tersimpan', saya: 'pertahankan versi Anda', mereka: 'biarkan terhapus' });
      if (pilih(kunci) === 'saya') { hasil.set(uid, s); dariSaya++; } else dariMereka++;
    } else if (m && !s) {
      if (!a) { hasil.set(uid, m); dariMereka++; continue; }           // baris baru mereka
      if (samaBaris(m, a)) { dariSaya++; continue; }                   // saya menghapus, mereka tidak menyentuh
      const kunci = `${uid}:hapus`;
      bentrok.push({ kunci, jenis: 'dihapus-saya', judul: namaBaris(m), label: 'Anda menghapusnya, tetapi sudah diubah di versi tersimpan', saya: 'tetap dihapus', mereka: 'pertahankan versi tersimpan' });
      if (pilih(kunci) === 'saya') dariSaya++; else { hasil.set(uid, m); dariMereka++; }
    }
  }

  // ── Urutan: rangka dari pihak yang MENGUBAH urutan; kalau dua-duanya, versi tersimpan yang menang ──
  const urutA = A.map(b => b.uid), urutS = S.map(b => b.uid), urutM = M.map(b => b.uid);
  const bersama = new Set(urutA.filter(u => petaS.has(u) && petaM.has(u)));
  const merekaTetap = urutanSama(urutM, urutA, bersama);
  const sayaTetap = urutanSama(urutS, urutA, bersama);
  const [rangka, sisip] = merekaTetap ? [urutS, urutM] : [urutM, urutS];
  const urut = rangka.filter(u => hasil.has(u));
  const diUrut = new Set(urut);
  sisip.forEach((uid, i) => {
    if (!hasil.has(uid) || diUrut.has(uid)) return;
    // Yang di daftar asalnya berada di ekor (tidak ada baris sesudahnya yang ikut) tetap di ekor. Selebihnya
    // sesudah baris yang mendahuluinya; tanpa pendahulu yang ikut = paling atas.
    let letak = 0;
    if (!sisip.slice(i + 1).some(u => diUrut.has(u))) letak = urut.length;
    else {
      for (let j = i - 1; j >= 0; j--) {
        const di = urut.indexOf(sisip[j]);
        if (di >= 0) { letak = di + 1; break; }
      }
    }
    urut.splice(letak, 0, uid);
    diUrut.add(uid);
  });

  return {
    isi: { kop: bakukanKop(kop as KopRab), baris: bakukanIsi(urut.map(u => hasil.get(u)!)) },
    bentrok,
    ringkas: { dariSaya, dariMereka, urutanMereka: !merekaTetap && !sayaTetap && !urutanSama(urutS, urutM, bersama) },
  };
}

/** "3 perubahan Anda dan 5 perubahan dari versi tersimpan digabung." — satu kalimat untuk toast. */
export function kalimatGabung(r: HasilGabungRab['ringkas'], oleh: string | null, olehSaya = false): string {
  // Tab kedua milik sendiri: menyebut nama akunnya sendiri sebagai "orang lain" itu benar tapi membingungkan.
  const mereka = olehSaya ? 'dari simpanan Anda di tab atau perangkat lain' : oleh ? `dari ${oleh}` : 'dari versi tersimpan';
  return `Digabung: ${r.dariSaya} baris membawa perubahan Anda, ${r.dariMereka} baris ${mereka}.`
    + (r.urutanMereka ? ' Urutan baris mengikuti versi tersimpan.' : '')
    + ' Periksa hasilnya, lalu Simpan.';
}
