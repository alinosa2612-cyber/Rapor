-- ============ APLIKASI RAPOR TPA - SKEMA SUPABASE ============
-- Jalankan SEKALI di Supabase > SQL Editor.

create table public.pengaturan (
  id int primary key default 1 check (id = 1),
  nama_tpa text not null default 'TPA Al-Ikhlas',
  alamat text not null default '',
  kepala text not null default '',
  logo text not null default ''          -- gambar kecil (data URL)
);
insert into public.pengaturan (id) values (1);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  nama text not null default '',
  role text check (role in ('admin','guru'))   -- null = belum diberi akses
);

create table public.tahun_ajaran (
  id uuid primary key default gen_random_uuid(),
  nama text not null,                                   -- contoh 2026/2027
  semester int not null check (semester in (1,2)),
  aktif boolean not null default false,
  input_mulai date,                                     -- jadwal penilaian
  input_selesai date,
  unique (nama, semester)
);

create table public.kelas (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  jilid text not null,                                  -- Iqra 1-6 / Al-Qur'an
  guru_id uuid references public.profiles(id) on delete set null
);

create table public.santri (
  id uuid primary key default gen_random_uuid(),
  nis text not null unique,
  nama text not null,
  nama_ortu text not null default '',
  kelas_id uuid references public.kelas(id) on delete set null
);

-- kode rahasia wali santri, dipisah agar hanya admin yang bisa membaca
create table public.santri_akses (
  santri_id uuid primary key references public.santri(id) on delete cascade,
  kode text not null default upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))
);

create table public.rapor (
  id uuid primary key default gen_random_uuid(),
  santri_id uuid not null references public.santri(id) on delete cascade,
  ta_id uuid not null references public.tahun_ajaran(id) on delete restrict,
  kelas_nama text not null default '',
  jilid text not null default '',
  wali_kelas text not null default '',
  membaca int check (membaca between 0 and 100),
  pengetahuan int check (pengetahuan between 0 and 100),
  surat int check (surat between 0 and 100),
  doa int check (doa between 0 and 100),
  ibadah int check (ibadah between 0 and 100),
  menulis int check (menulis between 0 and 100),
  adab int check (adab between 1 and 4),
  disiplin int check (disiplin between 1 and 4),
  rapi int check (rapi between 1 and 4),
  semangat int check (semangat between 1 and 4),
  sakit int not null default 0 check (sakit >= 0),
  izin int not null default 0 check (izin >= 0),
  alpa int not null default 0 check (alpa >= 0),
  catatan text not null default '',
  final boolean not null default false,
  unique (santri_id, ta_id)
);

-- ---------- fungsi bantu ----------
create function public.peran() returns text
language sql stable security definer set search_path = '' as
$$ select role from public.profiles where id = auth.uid() $$;

create function public.wali_kelas_dari(sid uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.santri s join public.kelas k on k.id = s.kelas_id
                  where s.id = sid and k.guru_id = auth.uid() and public.peran() = 'guru') $$;

create function public.jadwal_buka(t uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.tahun_ajaran a where a.id = t
     and (a.input_mulai is null or (now() at time zone 'Asia/Jakarta')::date >= a.input_mulai)
     and (a.input_selesai is null or (now() at time zone 'Asia/Jakarta')::date <= a.input_selesai)) $$;

-- akun baru otomatis punya profil TANPA akses
create function public.akun_baru() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email) values (new.id, coalesce(new.email,''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.akun_baru();

create function public.santri_baru() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.santri_akses (santri_id) values (new.id);
  return new;
end $$;
create trigger santri_kode after insert on public.santri
  for each row execute function public.santri_baru();

-- salin kelas, jilid, wali kelas ke rapor; rapor final tidak berubah saat santri naik kelas
create function public.isi_kelas_rapor() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if tg_op = 'UPDATE' then
    if old.final then
      new.kelas_nama := old.kelas_nama; new.jilid := old.jilid; new.wali_kelas := old.wali_kelas;
      return new;
    end if;
  end if;
  select k.nama, k.jilid, p.nama as guru into r
    from public.santri s left join public.kelas k on k.id = s.kelas_id
    left join public.profiles p on p.id = k.guru_id where s.id = new.santri_id;
  new.kelas_nama := coalesce(r.nama,''); new.jilid := coalesce(r.jilid,''); new.wali_kelas := coalesce(r.guru,'');
  return new;
end $$;
create trigger rapor_kelas before insert or update on public.rapor
  for each row execute function public.isi_kelas_rapor();

-- ---------- akses untuk wali santri (tanpa akun): NIS + kode ----------
create function public.rapor_wali(p_nis text, p_kode text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'santri', json_build_object('id', s.id, 'nis', s.nis, 'nama', s.nama, 'nama_ortu', s.nama_ortu),
    'pengaturan', (select row_to_json(p) from public.pengaturan p where p.id = 1),
    'tahun_ajaran', (select coalesce(json_agg(a), '[]'::json) from public.tahun_ajaran a),
    'rapor', (select coalesce(json_agg(r), '[]'::json) from public.rapor r where r.santri_id = s.id and r.final))
  from public.santri s join public.santri_akses x on x.santri_id = s.id
  where s.nis = trim(p_nis) and x.kode = upper(trim(p_kode)) $$;

-- ---------- hak akses tabel (wajib pada proyek Supabase baru) ----------
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.pengaturan, public.profiles, public.tahun_ajaran,
  public.kelas, public.santri, public.santri_akses, public.rapor to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function public.peran(), public.wali_kelas_dari(uuid), public.jadwal_buka(uuid) to authenticated;
grant execute on function public.rapor_wali(text, text) to anon, authenticated;

-- ---------- Row Level Security ----------
alter table public.pengaturan enable row level security;
alter table public.profiles enable row level security;
alter table public.tahun_ajaran enable row level security;
alter table public.kelas enable row level security;
alter table public.santri enable row level security;
alter table public.santri_akses enable row level security;
alter table public.rapor enable row level security;

create policy baca on public.pengaturan for select to authenticated using (public.peran() is not null);
create policy admin on public.pengaturan for all to authenticated using (public.peran() = 'admin') with check (public.peran() = 'admin');
create policy baca on public.profiles for select to authenticated using (id = auth.uid() or public.peran() is not null);
create policy admin on public.profiles for all to authenticated using (public.peran() = 'admin') with check (public.peran() = 'admin');
create policy baca on public.tahun_ajaran for select to authenticated using (public.peran() is not null);
create policy admin on public.tahun_ajaran for all to authenticated using (public.peran() = 'admin') with check (public.peran() = 'admin');
create policy baca on public.kelas for select to authenticated using (public.peran() is not null);
create policy admin on public.kelas for all to authenticated using (public.peran() = 'admin') with check (public.peran() = 'admin');
create policy admin on public.santri for all to authenticated using (public.peran() = 'admin') with check (public.peran() = 'admin');
create policy guru_baca on public.santri for select to authenticated using (public.wali_kelas_dari(id));
create policy admin on public.santri_akses for all to authenticated using (public.peran() = 'admin') with check (public.peran() = 'admin');
create policy admin on public.rapor for all to authenticated using (public.peran() = 'admin') with check (public.peran() = 'admin');
create policy guru_baca on public.rapor for select to authenticated using (public.wali_kelas_dari(santri_id));
create policy guru_tambah on public.rapor for insert to authenticated
  with check (public.wali_kelas_dari(santri_id) and public.jadwal_buka(ta_id));
create policy guru_ubah on public.rapor for update to authenticated
  using (not final and public.wali_kelas_dari(santri_id) and public.jadwal_buka(ta_id))
  with check (public.wali_kelas_dari(santri_id) and public.jadwal_buka(ta_id));

-- ---------- data awal ----------
insert into public.tahun_ajaran (nama, semester, aktif) values ('2026/2027', 1, true);
