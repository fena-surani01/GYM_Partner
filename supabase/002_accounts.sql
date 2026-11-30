-- Phase 1: user accounts with roles (admin / user). Run once, after schema.sql.
-- Supabase Auth stores passwords (bcrypt) and sessions; this adds profile, role and active flag.

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9._-]{3,30}$'),
  full_name text not null,
  email text not null unique,
  phone text,
  role text not null default 'user' check (role in ('admin','user')),
  is_active boolean not null default true,
  must_change_password boolean not null default true,
  member_id uuid references members(id) on delete set null, -- portal user linked to a gym member
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- True when the caller is an active admin. security definer so it can read profiles under RLS.
create function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and is_active)
$$;

alter table profiles enable row level security;
create policy "read own or admin" on profiles for select to authenticated using (id = auth.uid() or is_admin());
create policy "admin writes" on profiles for all to authenticated using (is_admin()) with check (is_admin());

-- Users may only change these two fields on their own row, through these functions.
create function mark_password_changed() returns void
language sql security definer set search_path = public as $$
  update profiles set must_change_password = false, updated_at = now() where id = auth.uid()
$$;

create function touch_login() returns void
language sql security definer set search_path = public as $$
  update profiles set last_login_at = now() where id = auth.uid()
$$;

-- Gym data: active admins only (user-portal read rules come in a later phase).
do $$
declare t text;
begin
  foreach t in array array['app_settings','staff','members','packages','invoices',
                           'payments','memberships','attendance','expenses']
  loop
    execute format('drop policy if exists "auth all" on %I', t);
    execute format('create policy "admin all" on %I for all to authenticated using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

-- Gym name is shown on the public landing and login pages.
create policy "public read settings" on app_settings for select to anon, authenticated using (true);

-- Member photos: only admins upload/change/delete.
drop policy "auth upload photos" on storage.objects;
drop policy "auth update photos" on storage.objects;
drop policy "auth delete photos" on storage.objects;
create policy "admin upload photos" on storage.objects for insert to authenticated with check (bucket_id = 'member-photos' and is_admin());
create policy "admin update photos" on storage.objects for update to authenticated using (bucket_id = 'member-photos' and is_admin());
create policy "admin delete photos" on storage.objects for delete to authenticated using (bucket_id = 'member-photos' and is_admin());

-- First admin = the oldest user already created in Authentication > Users.
insert into profiles (id, username, full_name, email, role, must_change_password)
select id, 'admin', 'Administrator', email, 'admin', false
from auth.users order by created_at limit 1
on conflict do nothing;
