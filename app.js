(function () {
  var root = document.getElementById('root'), dlg = document.getElementById('dlg');
  var me = null, D = {}, charts = [];
  var pilih = { ta: '', kelas: '', santri: '', grafik: '' };
  var JILID = ['Iqra 1', 'Iqra 2', 'Iqra 3', 'Iqra 4', 'Iqra 5', 'Iqra 6', "Al-Qur'an"];
  var by = function (list, id) { return list.find(function (x) { return x.id === id; }); };
  var admin = function () { return me.role === 'admin'; };
  var urut = function (list) { return list.slice().sort(function (a, b) { return String(a.nama).localeCompare(String(b.nama)); }); };

  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.id); toast.id = setTimeout(function () { t.hidden = true; }, 3500);
  }
  var gagal = function (e) { console.error(e); toast(e.message || 'Terjadi kesalahan.'); };
  function opsi(list, val, label, sel, kosong) {
    return (kosong !== undefined ? '<option value="">' + kosong + '</option>' : '') + list.map(function (x) {
      var v = val(x);
      return '<option value="' + esc(v) + '"' + (String(v) === String(sel) ? ' selected' : '') + '>' + esc(label(x)) + '</option>';
    }).join('');
  }
  var pick = function (list, sel, kosong, label) { return opsi(list, function (x) { return x.id; }, label || function (x) { return x.nama; }, sel, kosong); };

  async function muat() {
    var tabel = ['pengaturan', 'profiles', 'tahun_ajaran', 'kelas', 'santri', 'rapor'].concat(admin() ? ['santri_akses'] : []);
    var hasil = await Promise.all(tabel.map(function (t) { return API.all(t); }));
    D = { santri_akses: [] };
    tabel.forEach(function (t, i) { D[t] = hasil[i]; });
    D.set = D.pengaturan[0] || {};
    D.tahun_ajaran.sort(function (a, b) { return (a.nama + a.semester).localeCompare(b.nama + b.semester); });
    if (!by(D.tahun_ajaran, pilih.ta)) pilih.ta = (D.tahun_ajaran.find(function (t) { return t.aktif; }) || D.tahun_ajaran[0] || {}).id || '';
  }
  var kelasSaya = function () { return urut(D.kelas.filter(function (k) { return admin() || k.guru_id === me.id; })); };
  var raporDari = function (sid, ta) { return D.rapor.find(function (r) { return r.santri_id === sid && r.ta_id === (ta || pilih.ta); }); };
  var raporPeriode = function () { return D.rapor.filter(function (r) { return r.ta_id === pilih.ta && by(D.santri, r.santri_id); }); };

  /* ---------- LOGIN & WALI SANTRI ---------- */
  function layarMasuk(tab, pesan) {
    charts.forEach(function (c) { c.destroy(); }); charts = [];
    var wali = tab === 'wali';
    root.innerHTML = '<div class="masuk"><form id="fMasuk" class="kartu"><div class="lambang">۞</div><h1>Rapor Digital TPA</h1>'
      + '<div class="tab"><button type="button" data-tab="guru" class="' + (wali ? '' : 'on') + '">Admin / Ustadz</button><button type="button" data-tab="wali" class="' + (wali ? 'on' : '') + '">Wali Santri</button></div>'
      + (pesan ? '<p class="galat">' + esc(pesan) + '</p>' : '')
      + (wali ? '<label>NIS santri<input name="nis" required inputmode="numeric"></label><label>Kode rahasia dari TPA<input name="kode" required autocomplete="off"></label>'
              : '<label>Email<input name="email" type="email" required autocomplete="username"></label><label>Kata sandi<input name="pw" type="password" required autocomplete="current-password"></label>')
      + '<button class="btn utama">' + (wali ? 'Lihat Rapor' : 'Masuk') + '</button>'
      + (API.demo ? '<p class="info"><b>Mode demo.</b> ' + (wali ? 'NIS 2026001, kode DEMO12345' : 'admin@demo.id atau guru@demo.id, sandi demo123') + '</p>' : '')
      + '</form></div>';
    root.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { layarMasuk(b.dataset.tab); }; });
    document.getElementById('fMasuk').onsubmit = async function (e) {
      e.preventDefault();
      var f = e.target;
      try {
        if (wali) {
          var d = await API.wali(f.nis.value, f.kode.value);
          if (!d) return layarMasuk('wali', 'NIS atau kode tidak cocok.');
          return layarWali(d);
        }
        me = await API.login(f.email.value.trim(), f.pw.value);
        await mulai();
      } catch (err) { layarMasuk(tab, err.message); }
    };
  }
  function layarWali(d, ta) {
    var list = d.rapor.slice().sort(function (a, b) {
      var x = by(d.tahun_ajaran, a.ta_id), y = by(d.tahun_ajaran, b.ta_id);
      return (y.nama + y.semester).localeCompare(x.nama + x.semester);
    });
    var r = list.find(function (x) { return x.ta_id === ta; }) || list[0];
    root.innerHTML = '<div class="wali"><div class="alat no-print"><button class="btn" id="keluar">Keluar</button>'
      + (r ? '<select id="wTa">' + opsi(list, function (x) { return x.ta_id; }, function (x) { return labelTa(by(d.tahun_ajaran, x.ta_id)); }, r.ta_id) + '</select><button class="btn utama" data-cetak>Unduh PDF / Cetak</button>' : '')
      + '</div>' + (r ? '<div class="kertas">' + lembarRapor(d.pengaturan, d.santri, r, by(d.tahun_ajaran, r.ta_id)) + '</div>'
      : '<div class="kartu kosong">Rapor ' + esc(d.santri.nama) + ' belum diterbitkan.</div>') + '</div>';
    document.getElementById('keluar').onclick = function () { layarMasuk('wali'); };
    if (r) document.getElementById('wTa').onchange = function (e) { layarWali(d, e.target.value); };
    skala();
  }
  function skala() {
    var k = document.querySelector('.kertas');
    if (k) k.style.setProperty('--skala', Math.min(1, k.clientWidth / 794));
  }
  window.addEventListener('resize', skala);
  document.addEventListener('click', function (e) { if (e.target.closest('[data-cetak]')) window.print(); });

  /* ---------- KERANGKA ---------- */
  var MENU = [['dashboard', '🏠', 'Dashboard'], ['santri', '🧒', 'Data Santri'], ['nilai', '📝', 'Input Nilai'], ['rapor', '📄', 'Rapor & Rekap'],
    ['kelas', '🏫', 'Kelas / Jilid', 1], ['guru', '👳', 'Data Ustadz', 1], ['tahun', '🗓️', 'Tahun Ajaran & Jadwal', 1], ['pengaturan', '⚙️', 'Pengaturan', 1]];
  var halaman = function () {
    var h = location.hash.slice(1);
    return MENU.some(function (m) { return m[0] === h && (!m[3] || admin()); }) ? h : 'dashboard';
  };
  function render() {
    charts.forEach(function (c) { c.destroy(); }); charts = [];
    var h = halaman(), m = MENU.find(function (x) { return x[0] === h; }), ta = by(D.tahun_ajaran, pilih.ta), notif = daftarNotif();
    root.innerHTML = '<div class="app"><aside class="no-print"><div class="merek">' + (/^data:image\//.test(D.set.logo) ? '<img src="' + esc(D.set.logo) + '" alt="">' : '<span>۞</span>') + '<div><b>RAPOR DIGITAL</b><small>' + esc(D.set.nama_tpa) + '</small></div></div><nav>'
      + MENU.filter(function (x) { return !x[3] || admin(); }).map(function (x) { return '<a href="#' + x[0] + '" class="' + (x[0] === h ? 'on' : '') + '"><i>' + x[1] + '</i>' + x[2] + '</a>'; }).join('')
      + '</nav><svg class="masjid" viewBox="0 0 240 90" aria-hidden="true"><path fill="#6ee7b7" opacity=".35" d="M0 90V70q30-18 60 0t60 0 60 0 60 0v20z"/><path fill="#fde68a" d="M80 80V52h8q2-26 32-34 30 8 32 34h8v28zM52 80V30l7-10 7 10v50zM174 80V30l7-10 7 10v50z"/><path fill="#1e3a8a" d="M110 80V66q10-14 20 0v14z"/></svg></aside>'
      + '<main><header class="atas no-print"><button class="ikon burger" id="burger" aria-label="Menu">☰</button><div class="judulhal"><h1>' + m[2] + '</h1><p>Tahun Ajaran ' + esc(labelTa(ta)) + '</p></div>'
      + '<select id="gTa" aria-label="Periode">' + pick(D.tahun_ajaran, pilih.ta, undefined, labelTa) + '</select>'
      + '<a class="ikon" href="#dashboard" title="' + notif.length + ' notifikasi">🔔' + (notif.length ? '<sup>' + notif.length + '</sup>' : '') + '</a>'
      + '<div class="profil"><span>' + esc((me.nama || me.email).charAt(0).toUpperCase()) + '</span><div><b>' + esc(me.nama || me.email) + '</b><small>' + (admin() ? 'Admin / Kepala TPA' : 'Ustadz / Ustadzah') + '</small></div><button id="keluar">Keluar</button></div></header>'
      + (API.demo ? '<p class="info no-print">Mode demo: data contoh, hanya tersimpan di perangkat ini.</p>' : '') + '<div id="isi"></div></main></div>';
    document.getElementById('gTa').onchange = function (e) { pilih.ta = e.target.value; render(); };
    document.getElementById('burger').onclick = function () { document.body.classList.toggle('buka'); };
    document.getElementById('keluar').onclick = async function () { await API.logout(); me = null; location.hash = ''; layarMasuk('guru'); };
    HAL[h](document.getElementById('isi'));
  }
  window.addEventListener('hashchange', function () { document.body.classList.remove('buka'); if (me) { render(); scrollTo(0, 0); } });

  function daftarNotif() {
    var rp = raporPeriode(), n = [], ta = by(D.tahun_ajaran, pilih.ta);
    var belum = D.santri.filter(function (s) { return !raporDari(s.id); }).length;
    var draf = rp.filter(function (r) { return !r.final; }).length;
    if (belum) n.push(['📝', belum + ' santri belum diisi rapornya']);
    if (draf) n.push(['⏳', draf + ' rapor masih draf, menunggu finalisasi']);
    if (ta && ta.input_selesai) n.push(['🗓️', 'Batas input nilai: ' + ta.input_selesai.split('-').reverse().join('/')]);
    var tanpa = D.santri.filter(function (s) { return !s.kelas_id; }).length;
    if (tanpa) n.push(['⚠️', tanpa + ' santri belum punya kelas']);
    return n;
  }
  function grafik(id, config) {
    var c = document.getElementById(id);
    if (!window.Chart) { c.parentNode.innerHTML = '<p class="kosong">Grafik butuh koneksi internet (Chart.js).</p>'; return; }
    config.options = Object.assign({ responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { boxWidth: 10 } } } }, config.options);
    charts.push(new Chart(c, config));
  }
  var bar = function (p, warna) { return '<div class="bar"><i style="width:' + p + '%;background:' + (warna || 'var(--hijau)') + '"></i></div>'; };
  var kartu = function (judul, isi, cls) { return '<section class="kartu ' + (cls || '') + '"><h3>' + judul + '</h3>' + isi + '</section>'; };

  var HAL = {};
  HAL.dashboard = function (el) {
    var rp = raporPeriode(), final = rp.filter(function (r) { return r.final; }).length, total = D.santri.length;
    var guru = new Set(D.kelas.map(function (k) { return k.guru_id; }).filter(Boolean)).size;
    var stat = function (ikon, warna, label, nilai, ket) { return '<div class="kartu stat"><span style="background:' + warna + '">' + ikon + '</span><div><small>' + label + '</small><b>' + nilai + '</b><small>' + ket + '</small></div></div>'; };
    var rata = function (list, k) { var v = list.map(function (r) { return r[k]; }).filter(terisi); return v.length ? v.reduce(function (a, b) { return a + Number(b); }, 0) / v.length : 0; };
    var warna = ['#16a34a', '#2563eb', '#eab308', '#ef4444', '#9333ea', '#0891b2'];
    var sum = function (k) { return rp.reduce(function (a, r) { return a + (r[k] || 0); }, 0); };
    var anak = urut(D.santri);
    if (!by(D.santri, pilih.grafik)) pilih.grafik = (anak[0] || {}).id || '';

    el.innerHTML = '<div class="grid empat">'
      + stat('🧒', '#2563eb', 'Total Santri', total, admin() ? 'Terdaftar' : 'Di kelas Anda')
      + stat('✅', '#16a34a', 'Rapor Selesai', final, (total ? Math.round(final / total * 100) : 0) + '% dari total santri')
      + stat('🕒', '#f59e0b', 'Belum Finalisasi', total - final, 'Draf atau belum diisi')
      + stat('👳', '#7c3aed', 'Guru Penginput', guru, 'Wali kelas aktif') + '</div>'
      + '<div class="grid tiga">'
      + kartu('Perkembangan Capaian', '<div class="grafik"><canvas id="g1"></canvas></div>')
      + kartu('Monitoring Pengisian Rapor per Kelas', '<div class="gulir"><table><tr><th>Kelas</th><th>Santri</th><th>Selesai</th><th>Progres</th></tr>' + kelasSaya().map(function (k) {
        var s = D.santri.filter(function (x) { return x.kelas_id === k.id; });
        var f = s.filter(function (x) { var r = raporDari(x.id); return r && r.final; }).length, p = s.length ? Math.round(f / s.length * 100) : 0;
        return '<tr><td>' + esc(k.nama) + '<br><small>' + esc(k.jilid) + '</small></td><td>' + s.length + '</td><td>' + f + '</td><td>' + bar(p) + '<small>' + p + '%</small></td></tr>';
      }).join('') + '</table></div>')
      + kartu('Capaian Rata-rata per Aspek', ASPEK.map(function (a, i) {
        var v = Math.round(rata(rp, a[0]));
        return '<div class="capaian"><div><span>' + a[1].replace(/ \(.*/, '') + '</span><b>' + v + '</b></div>' + bar(v, warna[i]) + '</div>';
      }).join('')) + '</div>'
      + '<div class="grid tiga">'
      + kartu('Penilaian Sikap & Karakter', '<div class="sikap">' + SIKAP.map(function (s, i) {
        var v = rata(rp, s[0]), n = Math.round(v);
        return '<div><i>' + ['🤲', '⏰', '👕', '🔥'][i] + '</i><b>' + s[1] + '</b><span class="bintang">' + '★'.repeat(n) + '☆'.repeat(4 - n) + '</span><small>' + (SIKAP_NILAI[n] || 'Belum ada') + '</small></div>';
      }).join('') + '</div>')
      + kartu('Grafik Perkembangan Santri', '<select id="gs">' + pick(anak, pilih.grafik) + '</select><div class="grafik"><canvas id="g2"></canvas></div>')
      + kartu('Rekap Kehadiran', '<div class="hadir"><div><b>' + sum('sakit') + '</b>Sakit</div><div><b>' + sum('izin') + '</b>Izin</div><div><b>' + sum('alpa') + '</b>Alpa</div></div>') + '</div>'
      + '<div class="grid tiga">'
      + kartu('Notifikasi', daftarNotif().map(function (n) { return '<p class="notif"><i>' + n[0] + '</i>' + esc(n[1]) + '</p>'; }).join('') || '<p class="kosong">Semua beres. Alhamdulillah.</p>')
      + kartu('Aksi Cepat', '<div class="aksi"><a href="#nilai">📝<span>Input Nilai</span></a><a href="#rapor">🖨️<span>Cetak Rapor</span></a><a href="#santri">🧒<span>Data Santri</span></a>' + (admin() ? '<a href="#kelas">🏫<span>Kelola Kelas</span></a><a href="#tahun">🗓️<span>Atur Jadwal</span></a><a href="#pengaturan">⚙️<span>Pengaturan</span></a>' : '') + '</div>')
      + kartu('Santri Terbaru', D.santri.slice().sort(function (a, b) { return b.nis.localeCompare(a.nis); }).slice(0, 5).map(function (s) {
        var r = raporDari(s.id), st = r ? (r.final ? ['Selesai', 'ok'] : ['Draf', 'proses']) : ['Belum', 'belum'];
        return '<div class="baris"><div><b>' + esc(s.nama) + '</b><small>NIS ' + esc(s.nis) + '</small></div><span class="label ' + st[1] + '">' + st[0] + '</span></div>';
      }).join('') || '<p class="kosong">Belum ada santri.</p>') + '</div>';

    var hitung = function (p) { return ASPEK.map(function (a) { return rp.filter(function (r) { return predikat(r[a[0]]) === p; }).length; }); };
    grafik('g1', { type: 'bar', data: { labels: ['Membaca', 'Umum', 'Surat', 'Doa', 'Ibadah', 'Menulis'], datasets: ['A', 'B', 'C', 'D'].map(function (p, i) { return { label: p, data: hitung(p), backgroundColor: warna[i] }; }) }, options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
    function perkembangan() {
      var list = D.tahun_ajaran.filter(function (t) { return raporDari(pilih.grafik, t.id); });
      grafik('g2', { type: 'line', data: { labels: list.map(function (t) { return t.nama + ' S' + t.semester; }), datasets: [{ label: 'Rata-rata nilai', data: list.map(function (t) { var v = rataRata(raporDari(pilih.grafik, t.id)); return v === null ? null : Math.round(v); }), borderColor: '#059669', backgroundColor: '#059669', tension: .3 }] }, options: { scales: { y: { min: 0, max: 100 } } } });
    }
    perkembangan();
    document.getElementById('gs').onchange = function (e) { pilih.grafik = e.target.value; render(); };
  };

  /* ---------- DATA MASTER (tabel + formulir) ---------- */
  function form(judul, fields, data, simpan) {
    dlg.innerHTML = '<form method="dialog"><h3>' + judul + '</h3>' + fields.map(function (f) {
      var v = data[f[0]] == null ? '' : data[f[0]];
      var input = f[2] === 'select' ? '<select name="' + f[0] + '">' + f[3](v) + '</select>'
        : '<input name="' + f[0] + '" type="' + (f[2] || 'text') + '" value="' + esc(v) + '"' + (f[4] ? ' required' : '') + '>';
      return '<label>' + f[1] + input + '</label>';
    }).join('') + '<div class="tombol"><button type="button" class="btn" data-batal>Batal</button><button class="btn utama">Simpan</button></div></form>';
    dlg.querySelector('[data-batal]').onclick = function () { dlg.close(); };
    dlg.querySelector('form').onsubmit = async function (e) {
      e.preventDefault();
      var row = Object.fromEntries(new FormData(e.target));
      fields.forEach(function (f) { if (row[f[0]] === '' && (f[2] === 'select' || f[2] === 'date')) row[f[0]] = null; });
      if (data.id) row = Object.assign({}, data, row);
      try { await simpan(row); dlg.close(); await muat(); render(); toast('Tersimpan.'); } catch (err) { gagal(err); }
    };
    dlg.showModal();
  }
  function master(el, o) {
    var bisa = o.bisa !== false;
    el.innerHTML = kartu(o.judul, (o.catatan ? '<p class="info">' + o.catatan + '</p>' : '')
      + (bisa && o.tambah !== false ? '<button class="btn utama" id="tambah">+ Tambah</button>' : '')
      + '<input class="cari" id="cari" placeholder="Cari..."><div class="gulir"><table><thead><tr>' + o.kolom.map(function (k) { return '<th>' + k[0] + '</th>'; }).join('') + (bisa ? '<th></th>' : '') + '</tr></thead><tbody>'
      + o.data.map(function (x) {
        return '<tr>' + o.kolom.map(function (k) { return '<td>' + esc(k[1](x)) + '</td>'; }).join('') + (bisa ? '<td><button class="link" data-ubah="' + esc(x.id) + '">Ubah</button>' + (o.hapus !== false ? ' <button class="link merah" data-hapus="' + esc(x.id) + '">Hapus</button>' : '') + '</td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>' + (o.data.length ? '' : '<p class="kosong">Belum ada data.</p>'));
    var buka = function (x) { form((x.id ? 'Ubah ' : 'Tambah ') + o.judul, o.fields, x, o.simpan || function (row) { return API.save(o.tabel, row); }); };
    var t = document.getElementById('tambah');
    if (t) t.onclick = function () { buka({}); };
    document.getElementById('cari').oninput = function (e) {
      var q = e.target.value.toLowerCase();
      el.querySelectorAll('tbody tr').forEach(function (tr) { tr.hidden = !tr.textContent.toLowerCase().includes(q); });
    };
    el.querySelectorAll('[data-ubah]').forEach(function (b) { b.onclick = function () { buka(by(o.data, b.dataset.ubah)); }; });
    el.querySelectorAll('[data-hapus]').forEach(function (b) {
      b.onclick = async function () {
        if (!confirm('Hapus data ini? Tindakan ini tidak bisa dibatalkan.' + (o.tabel === 'santri' ? ' Semua rapor santri ini ikut terhapus.' : ''))) return;
        try { await API.remove(o.tabel, b.dataset.hapus); await muat(); render(); } catch (err) { gagal(err); }
      };
    });
  }
  var namaKelas = function (s) { var k = by(D.kelas, s.kelas_id); return k ? k.nama + ' (' + k.jilid + ')' : '-'; };
  var guruList = function () { return urut(D.profiles.filter(function (p) { return p.role; })); };

  HAL.santri = function (el) {
    var kolom = [['NIS', function (s) { return s.nis; }], ['Nama', function (s) { return s.nama; }], ['Orang Tua', function (s) { return s.nama_ortu; }], ['Kelas', namaKelas]];
    if (admin()) kolom.push(['Kode Wali', function (s) { var a = D.santri_akses.find(function (x) { return x.santri_id === s.id; }); return a ? a.kode : ''; }]);
    master(el, { judul: 'Santri', tabel: 'santri', bisa: admin(), data: urut(D.santri), kolom: kolom,
      catatan: admin() ? 'Berikan NIS dan Kode Wali hanya kepada orang tua santri yang bersangkutan.' : '',
      fields: [['nis', 'NIS', '', 0, 1], ['nama', 'Nama santri', '', 0, 1], ['nama_ortu', 'Nama orang tua / wali'], ['kelas_id', 'Kelas', 'select', function (v) { return pick(urut(D.kelas), v, '- belum ada -', function (k) { return k.nama + ' (' + k.jilid + ')'; }); }]] });
  };
  HAL.kelas = function (el) {
    master(el, { judul: 'Kelas', tabel: 'kelas', data: urut(D.kelas),
      kolom: [['Nama Kelas', function (k) { return k.nama; }], ['Jilid', function (k) { return k.jilid; }], ['Wali Kelas', function (k) { return (by(D.profiles, k.guru_id) || {}).nama || '-'; }]],
      fields: [['nama', 'Nama kelas', '', 0, 1], ['jilid', 'Jilid / tingkat', 'select', function (v) { return opsi(JILID, String, String, v); }], ['guru_id', 'Wali kelas', 'select', function (v) { return pick(guruList(), v, '- belum ada -'); }]] });
  };
  HAL.guru = function (el) {
    master(el, { judul: 'Ustadz', tabel: 'profiles', data: D.profiles, tambah: false, hapus: false,
      catatan: 'Akun baru dibuat di Supabase (Authentication > Users > Add user), lalu muncul di sini. Beri nama dan peran agar bisa masuk. Untuk mencabut akses, ubah perannya menjadi "tanpa akses".',
      kolom: [['Email', function (p) { return p.email; }], ['Nama', function (p) { return p.nama || '-'; }], ['Peran', function (p) { return p.role || 'tanpa akses'; }]],
      fields: [['nama', 'Nama lengkap', '', 0, 1], ['role', 'Peran', 'select', function (v) { return opsi([['', 'Tanpa akses'], ['guru', 'Ustadz/Ustadzah'], ['admin', 'Admin / Kepala TPA']], function (x) { return x[0]; }, function (x) { return x[1]; }, v); }]],
      simpan: function (row) {
        if (row.id === me.id && row.role !== 'admin') throw new Error('Anda tidak bisa mencabut peran admin sendiri.');
        return API.save('profiles', row);
      } });
  };
  HAL.tahun = function (el) {
    master(el, { judul: 'Tahun Ajaran', tabel: 'tahun_ajaran', data: D.tahun_ajaran.slice().reverse(),
      catatan: 'Ustadz hanya bisa mengisi nilai di antara tanggal mulai dan selesai. Kosongkan bila tidak dibatasi.',
      kolom: [['Tahun', function (t) { return t.nama; }], ['Semester', function (t) { return t.semester; }], ['Aktif', function (t) { return t.aktif ? 'Ya' : '-'; }], ['Input mulai', function (t) { return t.input_mulai || '-'; }], ['Input selesai', function (t) { return t.input_selesai || '-'; }]],
      fields: [['nama', 'Tahun ajaran (mis. 2026/2027)', '', 0, 1], ['semester', 'Semester', 'select', function (v) { return opsi([1, 2], String, String, v); }], ['aktif', 'Periode aktif', 'select', function (v) { return opsi([['false', 'Tidak'], ['true', 'Ya']], function (x) { return x[0]; }, function (x) { return x[1]; }, String(v === true)); }], ['input_mulai', 'Jadwal input mulai', 'date'], ['input_selesai', 'Jadwal input selesai', 'date']],
      simpan: async function (row) {
        row.semester = Number(row.semester); row.aktif = row.aktif === 'true';
        var saved = await API.save('tahun_ajaran', row);
        if (row.aktif) {
          var lain = D.tahun_ajaran.filter(function (t) { return t.aktif && t.id !== saved.id; });
          for (var i = 0; i < lain.length; i++) await API.save('tahun_ajaran', Object.assign({}, lain[i], { aktif: false }));
          pilih.ta = saved.id;
        }
      } });
  };

  /* ---------- INPUT NILAI ---------- */
  HAL.nilai = function (el) {
    var kelas = kelasSaya();
    if (!by(kelas, pilih.kelas)) pilih.kelas = (kelas[0] || {}).id || '';
    var anak = urut(D.santri.filter(function (s) { return s.kelas_id === pilih.kelas; }));
    if (!by(anak, pilih.santri)) pilih.santri = (anak[0] || {}).id || '';
    var s = by(anak, pilih.santri), r = (s && raporDari(s.id)) || { sakit: 0, izin: 0, alpa: 0, catatan: '' };
    var ta = by(D.tahun_ajaran, pilih.ta) || {};
    var hari = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
    var tutup = !admin() && ((ta.input_mulai && hari < ta.input_mulai) || (ta.input_selesai && hari > ta.input_selesai));
    var kunci = r.final || tutup;
    var dis = kunci ? ' disabled' : '';
    el.innerHTML = '<div class="nilai"><section class="kartu daftar"><label>Kelas<select id="nk">' + pick(kelas, pilih.kelas, undefined, function (k) { return k.nama + ' (' + k.jilid + ')'; }) + '</select></label>'
      + (anak.map(function (x) {
        var rr = raporDari(x.id);
        return '<button class="santri' + (x.id === pilih.santri ? ' on' : '') + '" data-s="' + esc(x.id) + '"><span>' + esc(x.nama) + '</span><em class="label ' + (rr ? rr.final ? 'ok">Selesai' : 'proses">Draf' : 'belum">Belum') + '</em></button>';
      }).join('') || '<p class="kosong">Belum ada santri di kelas ini.</p>') + '</section>'
      + (!s ? '' : '<form class="kartu" id="fn"><h3>' + esc(s.nama) + ' <small>NIS ' + esc(s.nis) + '</small></h3>'
        + (r.final ? '<p class="info">Rapor sudah final dan terkunci.' + (admin() ? '' : ' Hubungi admin untuk membukanya.') + '</p>' : tutup ? '<p class="info">Di luar jadwal input nilai.</p>' : '')
        + '<h4>Penilaian Utama (0-100)</h4>' + ASPEK.map(function (a) {
          return '<div class="aspek"><label for="n-' + a[0] + '">' + a[1] + '</label><input id="n-' + a[0] + '" name="' + a[0] + '" type="number" min="0" max="100" step="1" value="' + (terisi(r[a[0]]) ? r[a[0]] : '') + '"' + dis + '><b data-p></b><small data-d data-t="' + esc(a[2]) + '"></small></div>';
        }).join('')
        + '<h4>Sikap & Karakter</h4><div class="grid dua">' + SIKAP.map(function (k) {
          return '<label>' + k[1] + '<select name="' + k[0] + '"' + dis + '>' + opsi([4, 3, 2, 1], String, function (v) { return SIKAP_NILAI[v]; }, r[k[0]], '- pilih -') + '</select></label>';
        }).join('') + '</div><h4>Kehadiran (hari)</h4><div class="grid tiga">' + ['sakit', 'izin', 'alpa'].map(function (k) {
          return '<label>' + k.charAt(0).toUpperCase() + k.slice(1) + '<input name="' + k + '" type="number" min="0" value="' + (r[k] || 0) + '"' + dis + '></label>';
        }).join('') + '</div><label>Catatan / pesan motivasi<textarea name="catatan" rows="3" maxlength="300"' + dis + '>' + esc(r.catatan) + '</textarea></label>'
        + '<div class="tombol">' + (kunci ? (r.final && admin() ? '<button class="btn" name="aksi" value="buka">Buka kunci</button>' : '') : '<button class="btn" name="aksi" value="draf">Simpan Draf</button><button class="btn utama" name="aksi" value="final">Finalisasi Rapor</button>') + '</div></form>') + '</div>';
    document.getElementById('nk').onchange = function (e) { pilih.kelas = e.target.value; pilih.santri = ''; render(); };
    el.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () { pilih.santri = b.dataset.s; render(); }; });
    var f = document.getElementById('fn');
    if (!f) return;
    var hidup = function () {
      el.querySelectorAll('.aspek').forEach(function (div) {
        var v = div.querySelector('input').value, d = div.querySelector('[data-d]');
        var sah = v !== '' && v >= 0 && v <= 100;
        div.querySelector('[data-p]').textContent = sah ? predikat(Number(v)) : '-';
        d.textContent = sah ? deskripsi(Number(v), d.dataset.t) : '';
      });
    };
    f.oninput = hidup; hidup();
    f.onsubmit = async function (e) {
      e.preventDefault();
      var aksi = e.submitter.value, row;
      if (aksi === 'buka') row = Object.assign({}, r, { final: false });
      else {
        row = { santri_id: s.id, ta_id: pilih.ta, catatan: f.catatan.value.trim(), final: aksi === 'final' };
        ASPEK.concat(SIKAP).forEach(function (a) { var v = f.elements[a[0]].value; row[a[0]] = v === '' ? null : Number(v); });
        ['sakit', 'izin', 'alpa'].forEach(function (k) { row[k] = Number(f.elements[k].value) || 0; });
        if (row.final && !lengkap(row)) return toast('Lengkapi semua nilai dan sikap sebelum finalisasi.');
        if (row.final && !confirm('Finalisasi rapor ' + s.nama + '? Setelah itu terkunci dan bisa dilihat wali santri.')) return;
      }
      try { await API.save('rapor', row, 'santri_id,ta_id'); await muat(); render(); toast('Tersimpan.'); } catch (err) { gagal(err); }
    };
  };

  /* ---------- RAPOR & REKAP ---------- */
  var mode = 'satu';
  HAL.rapor = function (el) {
    var kelas = kelasSaya();
    if (pilih.kelas && !by(kelas, pilih.kelas)) pilih.kelas = '';
    var ids = kelas.map(function (k) { return k.id; });
    var anak = urut(D.santri.filter(function (s) { return pilih.kelas ? s.kelas_id === pilih.kelas : admin() || ids.indexOf(s.kelas_id) >= 0; }));
    var ada = anak.filter(function (s) { return raporDari(s.id); });
    if (!by(ada, pilih.santri)) pilih.santri = (ada[0] || {}).id || '';
    var ta = by(D.tahun_ajaran, pilih.ta);
    var satu = function (s) { return lembarRapor(D.set, s, raporDari(s.id), ta); };
    var isi = '';
    if (!ada.length) isi = '<div class="kartu kosong">Belum ada rapor pada periode ini.</div>';
    else if (mode === 'rekap') {
      isi = '<div class="kartu rekap"><h3>Rekap Nilai - ' + esc(D.set.nama_tpa) + '<br><small>' + esc(labelTa(ta)) + '</small></h3><div class="gulir"><table><tr><th>NIS</th><th>Nama</th><th>Kelas</th><th>Baca</th><th>Umum</th><th>Surat</th><th>Doa</th><th>Ibadah</th><th>Tulis</th><th>Rata</th><th>S/I/A</th><th>Status</th></tr>'
        + ada.map(function (s) {
          var r = raporDari(s.id), v = rataRata(r);
          return '<tr><td>' + esc(s.nis) + '</td><td>' + esc(s.nama) + '</td><td>' + esc(r.kelas_nama) + '</td>' + ASPEK.map(function (a) { return '<td>' + (terisi(r[a[0]]) ? r[a[0]] : '-') + '</td>'; }).join('')
            + '<td><b>' + (v === null ? '-' : Math.round(v)) + '</b></td><td>' + [r.sakit, r.izin, r.alpa].join('/') + '</td><td>' + (r.final ? 'Final' : 'Draf') + '</td></tr>';
        }).join('') + '</table></div></div>';
    } else isi = '<div class="kertas">' + (mode === 'semua' ? ada.map(satu).join('') : satu(by(ada, pilih.santri))) + '</div>';
    el.innerHTML = '<div class="alat no-print"><select id="rk">' + pick(kelas, pilih.kelas, admin() ? 'Semua kelas' : 'Semua kelas saya') + '</select>'
      + '<select id="rm">' + opsi([['satu', 'Satu santri'], ['semua', 'Semua rapor'], ['rekap', 'Rekap nilai']], function (x) { return x[0]; }, function (x) { return x[1]; }, mode) + '</select>'
      + (mode === 'satu' ? '<select id="rs">' + pick(ada, pilih.santri) + '</select>' : '') + (ada.length ? '<button class="btn utama" data-cetak>Cetak / Simpan PDF</button>' : '') + '</div>' + isi;
    document.getElementById('rk').onchange = function (e) { pilih.kelas = e.target.value; render(); };
    document.getElementById('rm').onchange = function (e) { mode = e.target.value; render(); };
    var rs = document.getElementById('rs');
    if (rs) rs.onchange = function (e) { pilih.santri = e.target.value; render(); };
    skala();
  };

  HAL.pengaturan = function (el) {
    var s = D.set;
    el.innerHTML = '<form class="kartu sempit" id="fp"><h3>Identitas TPA</h3><label>Nama TPA<input name="nama_tpa" required value="' + esc(s.nama_tpa) + '"></label><label>Alamat<input name="alamat" value="' + esc(s.alamat) + '"></label><label>Nama Kepala TPA<input name="kepala" value="' + esc(s.kepala) + '"></label><label>Logo (PNG/JPG)<input type="file" id="logo" accept="image/png,image/jpeg"></label><button class="btn utama">Simpan</button></form>';
    var logo = s.logo || '';
    document.getElementById('logo').onchange = function (e) {
      var file = e.target.files[0];
      if (!file) return;
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {   // diperkecil agar ringan
        var k = Math.min(1, 200 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        logo = c.toDataURL('image/png'); URL.revokeObjectURL(url); toast('Logo siap, klik Simpan.');
      };
      img.src = url;
    };
    document.getElementById('fp').onsubmit = async function (e) {
      e.preventDefault();
      var f = e.target;
      try { await API.save('pengaturan', { id: 1, nama_tpa: f.nama_tpa.value, alamat: f.alamat.value, kepala: f.kepala.value, logo: logo }); await muat(); render(); toast('Tersimpan.'); } catch (err) { gagal(err); }
    };
  };

  async function mulai() {
    if (!me) return layarMasuk('guru');
    if (!me.role) { await API.logout(); me = null; return layarMasuk('guru', 'Akun belum diberi akses. Hubungi admin TPA.'); }
    await muat(); render();
  }
  (async function () {
    try { me = await API.current(); await mulai(); } catch (e) { layarMasuk('guru', e.message); }
  })();
})();
