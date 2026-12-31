/* Lapisan data: Supabase bila config.js diisi, selain itu mode demo (tersimpan di perangkat ini saja). */
window.API = (function () {
  var cfg = window.CONFIG || {};
  if (cfg.url && cfg.key) {
    if (!window.supabase) throw new Error('Pustaka Supabase gagal dimuat. Periksa koneksi internet.');
    var sb = window.supabase.createClient(cfg.url, cfg.key);
    var ok = function (r) { if (r.error) throw new Error(r.error.message); return r.data; };
    var profile = async function () {
      var s = ok(await sb.auth.getSession()).session;
      if (!s) return null;
      return ok(await sb.from('profiles').select('*').eq('id', s.user.id).maybeSingle());
    };
    return {
      demo: false,
      current: profile,
      login: async function (email, password) { ok(await sb.auth.signInWithPassword({ email: email, password: password })); return profile(); },
      logout: async function () { await sb.auth.signOut(); },
      all: async function (table) {
        var key = table === 'santri_akses' ? 'santri_id' : 'id', out = [];
        for (var i = 0; ; i += 1000) {
          var page = ok(await sb.from(table).select('*').order(key).range(i, i + 999));
          out = out.concat(page);
          if (page.length < 1000) return out;
        }
      },
      save: async function (table, row, conflict) { return ok(await sb.from(table).upsert(row, conflict ? { onConflict: conflict } : undefined).select().single()); },
      remove: async function (table, id) {
        var data = ok(await sb.from(table).delete().eq('id', id).select());
        if (!data.length) throw new Error('Data tidak terhapus (tidak punya akses).');
      },
      wali: async function (nis, kode) { return ok(await sb.rpc('rapor_wali', { p_nis: nis, p_kode: kode })); }
    };
  }

  /* ---------- MODE DEMO ---------- */
  var uid = function () { return 'x' + Math.random().toString(36).slice(2, 10); };
  function seed() {
    var db = {
      pengaturan: [{ id: 1, nama_tpa: 'TPA Al-Ikhlas', alamat: 'Alamat TPA Anda', kepala: 'Ustadz Ahmad', logo: '' }],
      profiles: [{ id: 'adm', email: 'admin@demo.id', nama: 'Ustadz Ahmad', role: 'admin' },
                 { id: 'g1', email: 'guru@demo.id', nama: 'Ustadzah Aisyah', role: 'guru' },
                 { id: 'g2', email: 'guru2@demo.id', nama: 'Ustadz Hasan', role: 'guru' }],
      tahun_ajaran: [{ id: 't0', nama: '2025/2026', semester: 2, aktif: false, input_mulai: null, input_selesai: null },
                     { id: 't1', nama: '2026/2027', semester: 1, aktif: true, input_mulai: null, input_selesai: null }],
      kelas: [{ id: 'k1', nama: 'Abu Bakar', jilid: 'Iqra 2', guru_id: 'g1' }, { id: 'k2', nama: 'Umar', jilid: 'Iqra 5', guru_id: 'g2' },
              { id: 'k3', nama: 'Utsman', jilid: "Al-Qur'an", guru_id: 'g1' }],
      santri: [], santri_akses: [], rapor: []
    };
    'Ahmad Fadil,Aisyah Putri,Rayyan Maulana,Naura Azzahra,Bilal Ramadhan,Khadijah Nur,Yusuf Alfarizi,Hana Salsabila,Ibrahim Hakim,Maryam Zahira,Zaid Akbar,Salma Humaira'
      .split(',').forEach(function (nama, i) {
        var id = 's' + i, k = db.kelas[i % 3];
        db.santri.push({ id: id, nis: String(2026001 + i), nama: nama, nama_ortu: 'Wali ' + nama.split(' ')[0], kelas_id: k.id });
        db.santri_akses.push({ santri_id: id, kode: i ? uid().toUpperCase() : 'DEMO12345' });
        ['t0', 't1'].forEach(function (t, n) {
          if (n === 1 && i > 8) return;
          var v = function (x) { return Math.min(98, 62 + (i * 7 + x * 5) % 28 + n * 6); };
          db.rapor.push({ id: t + id, santri_id: id, ta_id: t, kelas_nama: k.nama, jilid: k.jilid,
            wali_kelas: db.profiles.find(function (p) { return p.id === k.guru_id; }).nama,
            membaca: v(0), pengetahuan: v(1), surat: v(2), doa: v(3), ibadah: v(4), menulis: v(5),
            adab: 3 + i % 2, disiplin: 2 + i % 3, rapi: 3, semangat: 4 - i % 2, sakit: i % 3, izin: i % 2, alpa: 0,
            catatan: 'Alhamdulillah, terus semangat mengaji dan murojaah di rumah.', final: n === 0 || i < 7 });
        });
      });
    return db;
  }
  var db, me = null;
  try { db = JSON.parse(localStorage.getItem('rapor-demo')); me = localStorage.getItem('rapor-demo-me'); } catch (e) {}
  if (!db) db = seed();
  var keep = function () {
    try { localStorage.setItem('rapor-demo', JSON.stringify(db)); me ? localStorage.setItem('rapor-demo-me', me) : localStorage.removeItem('rapor-demo-me'); } catch (e) {}
  };
  var copy = function (x) { return JSON.parse(JSON.stringify(x)); };
  var profileNow = function () { return copy(db.profiles.find(function (p) { return p.id === me; }) || null); };
  return {
    demo: true,
    current: async function () { return profileNow(); },
    login: async function (email, pw) {
      var p = db.profiles.find(function (x) { return x.email === email; });
      if (!p || pw !== 'demo123') throw new Error('Email atau kata sandi salah.');
      me = p.id; keep(); return profileNow();
    },
    logout: async function () { me = null; keep(); },
    all: async function (t) {
      var rows = db[t], p = profileNow();
      if (p && p.role === 'guru') {
        var mine = db.santri.filter(function (s) { return db.kelas.some(function (k) { return k.id === s.kelas_id && k.guru_id === p.id; }); }).map(function (s) { return s.id; });
        if (t === 'santri') rows = rows.filter(function (s) { return mine.indexOf(s.id) >= 0; });
        if (t === 'rapor') rows = rows.filter(function (r) { return mine.indexOf(r.santri_id) >= 0; });
        if (t === 'santri_akses') rows = [];
      }
      return copy(rows);
    },
    save: async function (t, row) {
      var list = db[t];
      var old = list.find(function (x) { return t === 'rapor' ? x.santri_id === row.santri_id && x.ta_id === row.ta_id : x.id === row.id; });
      if (t === 'santri' && list.some(function (x) { return x.nis === row.nis && x !== old; })) throw new Error('NIS sudah dipakai.');
      if (t === 'rapor' && !(old && old.final)) {
        var s = db.santri.find(function (x) { return x.id === row.santri_id; });
        var k = db.kelas.find(function (x) { return x.id === s.kelas_id; }) || {};
        var g = db.profiles.find(function (x) { return x.id === k.guru_id; }) || {};
        row = Object.assign({}, row, { kelas_nama: k.nama || '', jilid: k.jilid || '', wali_kelas: g.nama || '' });
      }
      if (old) Object.assign(old, row);
      else {
        old = Object.assign({ id: uid() }, row); list.push(old);
        if (t === 'santri') db.santri_akses.push({ santri_id: old.id, kode: uid().toUpperCase() });
      }
      keep(); return copy(old);
    },
    remove: async function (t, id) {
      if (t === 'tahun_ajaran' && db.rapor.some(function (r) { return r.ta_id === id; })) throw new Error('Tahun ajaran sudah punya rapor.');
      db[t] = db[t].filter(function (x) { return x.id !== id; });
      if (t === 'santri') db.rapor = db.rapor.filter(function (r) { return r.santri_id !== id; });
      keep();
    },
    wali: async function (nis, kode) {
      var s = db.santri.find(function (x) { return x.nis === nis.trim(); });
      var a = s && db.santri_akses.find(function (x) { return x.santri_id === s.id; });
      if (!a || a.kode !== kode.trim().toUpperCase()) return null;
      return copy({ santri: s, pengaturan: db.pengaturan[0], tahun_ajaran: db.tahun_ajaran,
        rapor: db.rapor.filter(function (r) { return r.santri_id === s.id && r.final; }) });
    }
  };
})();
