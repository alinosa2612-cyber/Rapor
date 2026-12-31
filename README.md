# Rapor Digital TPA

## 1. Rancangan
Teknologi: HTML + CSS + JavaScript murni, Supabase (database + login), Chart.js (grafik),
cetak/PDF lewat fitur cetak browser dengan CSS `@media print` (teks tajam, tanpa pustaka tambahan).

| Fitur | Admin / Kepala TPA | Ustadz/ah | Wali Santri |
|---|---|---|---|
| Kelola santri, kelas, ustadz, tahun ajaran, jadwal | Ya | - | - |
| Lihat santri | Semua | Kelasnya | Anaknya |
| Input nilai, absensi, catatan | Ya | Kelasnya, sesuai jadwal | - |
| Buka kunci rapor final | Ya | - | - |
| Cetak rapor / rekap | Semua | Kelasnya | Rapor final anaknya |

Wali santri tidak perlu akun: cukup **NIS + kode rahasia** (kolom "Kode Wali" di Data Santri, hanya terlihat admin).
Predikat: A 86-100, B 71-85, C 56-70, D 0-55 (ubah di `web/js/rapor.js`).

## 2. Struktur folder
```
rapor-tpa/
├── README.md
├── netlify.toml           pengaturan Netlify
├── supabase/schema.sql    skema database + aturan keamanan (RLS)
└── web/                   <- folder ini yang di-hosting
    ├── index.html
    ├── config.js          URL dan kunci Supabase (kosong = mode demo)
    ├── css/app.css        tampilan dashboard
    ├── css/rapor.css      lembar rapor A4 dan mode cetak
    └── js/
        ├── data.js        sambungan Supabase + mode demo
        ├── rapor.js       aspek nilai, predikat, lembar rapor
        └── app.js         login, dashboard, data master, input nilai, rekap
```

## 3. Skema database (detail di schema.sql)
- `pengaturan` nama TPA, alamat, kepala, logo
- `profiles` akun admin/guru
- `tahun_ajaran` tahun, semester, periode aktif, jadwal input
- `kelas` nama, jilid (Iqra 1-6 / Al-Qur'an), wali kelas
- `santri` NIS, nama, orang tua, kelas
- `santri_akses` kode rahasia wali
- `rapor` 6 nilai, 4 sikap, kehadiran, catatan, status final (satu per santri per semester)

## 4. Coba di komputer (mode demo)
Klik dua kali `web/index.html`. Atau, bila Python terpasang:
```
cd web
python -m http.server 8000
```
lalu buka http://localhost:8000

Akun demo: admin@demo.id / demo123, guru@demo.id / demo123. Wali: NIS 2026001, kode DEMO12345.

## 5. Coba di HP
- Komputer dan HP di Wi-Fi yang sama, jalankan perintah Python di atas.
- Cek alamat IP komputer (`ipconfig` di Windows), lalu di HP buka `http://ALAMAT-IP:8000`
- Atau langsung hosting (langkah 7) dan buka alamatnya di HP.
Data mode demo terpisah di tiap perangkat.

## 6. Sambungkan ke Supabase
1. Daftar di supabase.com, buat project baru (pilih region Singapore).
2. SQL Editor > tempel seluruh isi `supabase/schema.sql` > Run.
3. Authentication: **matikan pendaftaran mandiri** ("Allow new users to sign up").
4. Authentication > Users > Add user: buat akun admin (email + sandi kuat, centang auto confirm).
5. SQL Editor, jalankan (ganti emailnya):
   ```sql
   update public.profiles set role='admin', nama='Nama Kepala TPA' where email='email-anda@contoh.com';
   ```
6. Project Settings > API Keys: salin Project URL dan kunci **publishable** (atau anon) ke `web/config.js`.
   JANGAN memakai kunci secret / service_role.
7. Akun ustadz: buat di Add user, lalu di aplikasi menu Data Ustadz beri nama dan peran.

Urutan mengisi data: Pengaturan > Tahun Ajaran > Kelas > Santri > Input Nilai.

## 7. Hosting gratis (Netlify)
1. Daftar/masuk di netlify.com.
2. Buka app.netlify.com/drop, seret folder **web** (yang config.js-nya sudah diisi).
3. Selesai. Alamatnya bisa diganti di pengaturan project.
### Lewat GitHub (update otomatis)
1. Buat repository baru di github.com (Private, akun pribadi).
2. "uploading an existing file", seret semua ISI folder rapor-tpa (web, supabase, netlify.toml, README.md), lalu Commit.
3. Netlify > Add new project > Import an existing project > GitHub > pilih repository.
4. Build command kosong, Publish directory: web (sudah diatur netlify.toml). Deploy.
Setiap perubahan yang di-commit akan tayang otomatis (memakai kredit deploy).

Alternatif: GitHub Pages atau Cloudflare Pages.

## 8. Cetak / PDF
Menu Rapor & Rekap > Cetak / Simpan PDF. Di dialog cetak: tujuan "Save as PDF", ukuran A4,
skala 100%, aktifkan "Background graphics", matikan header/footer.

## 9. Penting
- Paket gratis Supabase menjeda project setelah sekitar 1 minggu tanpa aktivitas (misalnya saat libur).
  Buka dashboard Supabase lalu Resume; data tidak hilang.
- Paket gratis tidak menyediakan cadangan otomatis seperti paket berbayar. Setiap akhir semester,
  simpan PDF rapor dan ekspor tabel dari Supabase.
- Ini data anak-anak: pakai sandi kuat, dan bagikan kode wali hanya kepada orang tuanya.
