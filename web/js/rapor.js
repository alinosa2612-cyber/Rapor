/* Aturan penilaian dan tampilan lembar rapor. Ubah di sini bila ketentuan TPA berbeda. */
var ASPEK = [
  ['membaca', 'Kelancaran Membaca (Iqra / Al-Qur\'an)', 'membaca Iqra/Al-Qur\'an'],
  ['pengetahuan', 'Pengetahuan Umum', 'memahami pengetahuan umum keislaman'],
  ['surat', 'Hafalan Surat Pendek (Juz Amma)', 'menghafal surat pendek'],
  ['doa', 'Hafalan Doa Harian', 'menghafal doa harian'],
  ['ibadah', 'Praktik Ibadah (Wudhu & Shalat)', 'mempraktikkan wudhu dan shalat'],
  ['menulis', 'Menulis Arab / Pegon', 'menulis Arab dan pegon']
];
var SIKAP = [['adab', 'Adab terhadap Guru & Orang Tua'], ['disiplin', 'Kedisiplinan'], ['rapi', 'Kerapihan'], ['semangat', 'Semangat Belajar']];
var SIKAP_NILAI = { 4: 'Sangat Baik', 3: 'Baik', 2: 'Cukup', 1: 'Perlu Bimbingan' };

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function terisi(v) { return v !== null && v !== undefined && v !== ''; }
function predikat(v) { return !terisi(v) ? '-' : v >= 86 ? 'A' : v >= 71 ? 'B' : v >= 56 ? 'C' : 'D'; }
function deskripsi(v, teks) {
  var p = predikat(v);
  return p === 'A' ? 'Sangat baik dalam ' + teks + '. Pertahankan.' : p === 'B' ? 'Baik dalam ' + teks + ', terus ditingkatkan.'
    : p === 'C' ? 'Cukup dalam ' + teks + ', perlu lebih banyak latihan.' : p === 'D' ? 'Perlu bimbingan dalam ' + teks + '.' : '-';
}
function rataRata(r) {
  var v = ASPEK.map(function (a) { return r[a[0]]; }).filter(terisi);
  return v.length ? v.reduce(function (a, b) { return a + Number(b); }, 0) / v.length : null;
}
function lengkap(r) { return ASPEK.concat(SIKAP).every(function (a) { return terisi(r[a[0]]); }); }
function labelTa(t) { return t ? t.nama + ' - Semester ' + t.semester : '-'; }

function lembarRapor(set, santri, r, ta) {
  var logo = /^data:image\//.test(set.logo) ? '<img src="' + esc(set.logo) + '" alt="Logo">' : '<div class="logo-kosong">۞</div>';
  var id = function (k, v) { return '<div><span>' + k + '</span><b>: ' + esc(v || '-') + '</b></div>'; };
  var ttd = function (jabatan, nama) { return '<div><p>' + jabatan + '</p><p class="nama">' + esc(nama || '........................') + '</p></div>'; };
  return '<article class="lembar"><div class="bingkai">'
    + (r.final ? '' : '<div class="draf">DRAF</div>')
    + '<header>' + logo + '<div><p class="arab" lang="ar" dir="rtl">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ</p><h2>' + esc(set.nama_tpa) + '</h2><p>' + esc(set.alamat) + '</p></div><div class="ruang"></div></header>'
    + '<h3 class="judul">LAPORAN HASIL BELAJAR SANTRI</h3><div class="identitas">'
    + id('Nama Santri', santri.nama) + id('Jilid / Tingkat', r.jilid) + id('NIS', santri.nis) + id('Kelas', r.kelas_nama)
    + id('Semester', ta && ta.semester) + id('Tahun Ajaran', ta && ta.nama) + '</div>'
    + '<h4>A. Penilaian Utama</h4><table><thead><tr><th>Aspek</th><th>Nilai</th><th>Predikat</th><th>Deskripsi</th></tr></thead><tbody>'
    + ASPEK.map(function (a) {
      return '<tr><td>' + a[1] + '</td><td class="c">' + (terisi(r[a[0]]) ? r[a[0]] : '-') + '</td><td class="c"><b>' + predikat(r[a[0]]) + '</b></td><td>' + deskripsi(r[a[0]], a[2]) + '</td></tr>';
    }).join('') + '</tbody></table>'
    + '<div class="dua"><div><h4>B. Sikap & Karakter</h4><table><tbody>' + SIKAP.map(function (s) { return '<tr><td>' + s[1] + '</td><td class="c">' + (SIKAP_NILAI[r[s[0]]] || '-') + '</td></tr>'; }).join('') + '</tbody></table></div>'
    + '<div><h4>C. Kehadiran</h4><table><tbody><tr><td>Sakit</td><td class="c">' + (r.sakit || 0) + ' hari</td></tr><tr><td>Izin</td><td class="c">' + (r.izin || 0) + ' hari</td></tr><tr><td>Alpa</td><td class="c">' + (r.alpa || 0) + ' hari</td></tr></tbody></table></div></div>'
    + '<h4>D. Catatan Ustadz/Ustadzah</h4><div class="catatan">' + esc(r.catatan || '-') + '</div>'
    + '<p class="ket">Predikat: A (86–100), B (71–85), C (56–70), D (0–55)</p>'
    + '<div class="ttd">' + ttd('Orang Tua / Wali', santri.nama_ortu) + ttd('Wali Kelas', r.wali_kelas) + ttd('Kepala TPA', set.kepala) + '</div>'
    + '</div></article>';
}
