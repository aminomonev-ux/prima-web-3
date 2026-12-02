// Regresi zoom tampilan narasi LKJIP (selera layar, bukan isi dokumen).
// Jalankan: npx tsx scripts/test-lkjip-zoom-narasi.mts
import { readFileSync } from 'node:fs';
import { PILIHAN_ZOOM, ZOOM_MAKS, bacaPilihanZoom, labelZoom, skalaZoom } from '../lib/lkjip/zoom-narasi';

let lulus = 0, gagal = 0;
const cek = (nama: string, ok: boolean, info?: unknown) => {
  if (ok) lulus++; else { gagal++; console.error(`✗ ${nama}`, info ?? ''); }
};

// A. Hitungan skala.
cek('A1 pas lebar = kartu ÷ kotak, dibulatkan ke bawah', skalaZoom('pas', 1088, 615) === 1.76, skalaZoom('pas', 1088, 615));
cek('A2 pas lebar tak pernah di atas batas', skalaZoom('pas', 5000, 615) === ZOOM_MAKS);
cek('A3 kartu sempit tetap 1 (tidak mengecil)', skalaZoom('pas', 322, 615) === 1 && skalaZoom(150, 322, 615) === 1);
cek('A4 angka tetap dipakai bila muat', skalaZoom(125, 1088, 615) === 1.25 && skalaZoom(150, 1088, 615) === 1.5);
cek('A5 angka dibatasi pas lebar (kotak tak lebih lebar dari kartu)', skalaZoom(150, 800, 615) === 1.3, skalaZoom(150, 800, 615));
cek('A6 100% selalu 1', skalaZoom(100, 2000, 615) === 1);
cek('A7 ukuran belum terbaca = 1', skalaZoom('pas', 0, 615) === 1 && skalaZoom('pas', 1000, 0) === 1);
cek('A8 kotak hasil zoom tidak melebihi kartu', [400, 700, 900, 1088, 1600].every(w => PILIHAN_ZOOM.every(p => { const k = skalaZoom(p, w, 615); return k === 1 || 615 * k <= w; })));

// B. Pilihan tersimpan & label.
cek('B1 teks tersimpan dibaca', bacaPilihanZoom('125') === 125 && bacaPilihanZoom('pas') === 'pas');
cek('B2 teks rusak/kosong = pas', bacaPilihanZoom('999') === 'pas' && bacaPilihanZoom(null) === 'pas' && bacaPilihanZoom('') === 'pas');
cek('B3 label pas menyebut persen nyata', labelZoom('pas', 1.76) === 'Pas lebar (176%)' && labelZoom(125, 1.25) === '125%');

// C. Layar: zoom hanya tampilan, kotak teks diperbesar utuh, penggaris ikut faktor yang sama.
const tt = readFileSync('app/(dashboard)/lkjip/[id]/TiptapNarasi.tsx', 'utf8');
const pg = readFileSync('app/(dashboard)/lkjip/[id]/PenggarisNarasi.tsx', 'utf8');
cek('C1 kotak teks di-zoom utuh', tt.includes('.lk-tt-content { zoom: var(--lk-zoom, 1); }'));
cek('C2 lebar blok ikut faktor zoom', tt.includes('max-width: calc((var(--lk-tulis-px, ${PX_TULIS}px) + 30px) * var(--lk-zoom, 1))'));
cek('C3 variabel --lk-zoom dipasang dari skalaZoom', tt.includes("'--lk-zoom': String(zoom)") && /const zoom = skalaZoom\(pilihanZoom, lebarKartu, Math\.floor\(lebarDxa \/ 15\) \+ 30\)/.test(tt));
cek('C4 lebar kartu diukur dari induk blok', tt.includes('const induk = akar?.parentElement;') && tt.includes('ref={setAkar}'));
cek('C5 pita penggaris dilebarkan dengan faktor yang sama', pg.includes('width: min(calc(var(--lk-tulis-px, ${PX_TULIS}px) * var(--lk-zoom, 1)), 100%)'));
cek('C6 angka 0 penggaris tetap di huruf pertama (padding ikut zoom)', pg.includes('padding: 3px calc(14px * var(--lk-zoom, 1)) 2px'));
cek('C7 pemilih zoom menyimpan lewat aturZoom', tt.includes('onChange={e => aturZoom(bacaPilihanZoom(e.target.value))}'));
cek('C8 zoom tidak ikut ke isi yang disimpan', !/zoom/i.test(readFileSync('lib/lkjip/docgen.ts', 'utf8')) && !/zoom/i.test(readFileSync('lib/lkjip/schemas.ts', 'utf8')));

console.log(`\n${lulus} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
