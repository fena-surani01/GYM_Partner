-- Phases 2-5: logs, modules + per-user access, landing content, announcements, member-portal access.
-- Run once, after schema.sql and 002_accounts.sql.

-- ================= logs =================
create table email_logs (
  id bigint generated always as identity primary key,
  to_email text not null,
  subject text not null,
  status text not null check (status in ('sent','failed')),
  error text,
  sent_at timestamptz not null default now()
);

create table audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_email text,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on audit_logs (created_at desc);

alter table email_logs enable row level security;
alter table audit_logs enable row level security;
create policy "admin reads" on email_logs for select to authenticated using (is_admin());
create policy "admin reads" on audit_logs for select to authenticated using (is_admin());

-- Records who changed what. Rows from the Edge Function (service role) are logged there explicitly.
create function audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into audit_logs (actor_id, actor_email, action, entity, entity_id)
  values (auth.uid(), (select email from profiles where id = auth.uid()), lower(tg_op), tg_table_name,
          coalesce(r->>'id', r->>'key'));
  return null;
end $$;

-- ================= modules =================
create table modules (
  key text primary key,
  name text not null,
  icon text not null default 'Box',
  route text not null,
  sort_order int not null default 0,
  is_enabled boolean not null default true,
  show_in_admin boolean not null default true,
  show_in_user boolean not null default false,
  show_on_landing boolean not null default false,
  admin_allowed boolean not null default true,    -- can this module exist in the admin portal?
  user_allowed boolean not null default false,    -- ...in the member portal?
  landing_allowed boolean not null default false, -- ...on the landing page?
  locked boolean not null default false,          -- settings: never disabled, or admins lock themselves out
  check (show_in_admin = false or admin_allowed),
  check (show_in_user = false or user_allowed),
  check (show_on_landing = false or landing_allowed),
  check (not locked or (is_enabled and show_in_admin))
);

insert into modules (key, name, icon, route, sort_order, show_in_admin, show_in_user, show_on_landing, admin_allowed, user_allowed, landing_allowed, locked) values
  ('dashboard',     'Dashboard',     'LayoutDashboard', 'dashboard',     1,  true,  true,  false, true,  true,  false, false),
  ('reports',       'Reports',       'BarChart3',       'reports',       2,  true,  false, false, true,  false, false, false),
  ('attendance',    'Attendance',    'Fingerprint',     'attendance',    3,  true,  true,  false, true,  true,  false, false),
  ('invoices',      'Invoices',      'Wallet',          'invoices',      4,  true,  true,  false, true,  true,  false, false),
  ('plans',         'Plans',         'CreditCard',      'plans',         5,  true,  true,  true,  true,  true,  true,  false),
  ('staff',         'Staff',         'Briefcase',       'staff',         6,  true,  false, false, true,  false, false, false),
  ('members',       'Members',       'Users',           'members',       7,  true,  false, false, true,  false, false, false),
  ('notifications', 'Notifications', 'Bell',            'notifications', 8,  true,  true,  false, true,  true,  false, false),
  ('users',         'Users',         'UserCog',         'users',         9,  false, false, false, true,  false, false, false),
  ('profile',       'Profile',       'CircleUser',      'profile',       10, false, true,  false, false, true,  false, false),
  ('settings',      'Settings',      'Settings',        'settings',      11, true,  false, false, true,  false, false, true);

create table user_module_access (
  user_id uuid not null references profiles(id) on delete cascade,
  module_key text not null references modules(key) on delete cascade,
  allowed boolean not null,
  primary key (user_id, module_key)
);

alter table modules enable row level security;
alter table user_module_access enable row level security;
create policy "everyone reads" on modules for select to anon, authenticated using (true);
create policy "admin writes" on modules for all to authenticated using (is_admin()) with check (is_admin());
create policy "own overrides" on user_module_access for select to authenticated using (user_id = auth.uid());
create policy "admin writes" on user_module_access for all to authenticated using (is_admin()) with check (is_admin());

-- Server-side module guard. portal: 'admin' | 'user' | 'landing'.
-- Member portal: per-user override wins over the module default; a globally disabled module is off for everyone.
create function module_allowed(k text, portal text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select m.is_enabled and case portal
      when 'admin' then m.show_in_admin
      when 'landing' then m.show_on_landing
      else m.user_allowed and coalesce(
        (select a.allowed from user_module_access a where a.user_id = auth.uid() and a.module_key = m.key),
        m.show_in_user)
    end
    from modules m where m.key = k), false)
$$;

-- The gym member linked to the signed-in portal user (null for admins / unlinked users).
create function my_member_id() returns uuid
language sql stable security definer set search_path = public as $$
  select member_id from profiles where id = auth.uid() and is_active and role = 'user'
$$;

-- ================= plans on the landing page =================
alter table packages
  add column features text[] not null default '{}',
  add column is_highlight boolean not null default false,
  add column show_on_landing boolean not null default true;

update packages set is_highlight = true where name = 'GYM 1 YEAR';
update packages set features = array['Full strength & cardio floor', 'Locker room access', 'Free fitness assessment'] where plan_type = 'basic';
update packages set features = array['1-on-1 coach, 3x a week', 'Custom diet plan', 'Monthly body scan'] where plan_type = 'pt';

-- ================= landing content =================
create table landing_sections (
  key text primary key check (key in ('hero','features','plans','about','contact')),
  title text not null default '',
  subtitle text not null default '',
  content jsonb not null default '{}',
  is_visible boolean not null default true,
  sort_order int not null default 0,
  updated_at timestamptz not null default now()
);

insert into landing_sections (key, title, subtitle, content, sort_order) values
  ('hero', 'Built for the ones who show up.',
   'Strength, swimming, yoga and more under one roof. Real coaches, honest plans, zero excuses.',
   '{"badge":"Open daily · 5 AM – 11 PM","button_text":"See plans","button_link":"#plans","image_url":""}', 1),
  ('features', 'Everything you need to train', 'One membership, every kind of workout.',
   '{"items":[
      {"icon":"Dumbbell","title":"Strength floor","text":"Racks, platforms and free weights up to 50 kg dumbbells."},
      {"icon":"Waves","title":"Swimming pool","text":"Temperature-controlled lanes with certified lifeguards."},
      {"icon":"HeartPulse","title":"Cardio zone","text":"Treadmills, rowers and bikes with heart-rate tracking."},
      {"icon":"Users","title":"Group classes","text":"Zumba, yoga and HIIT sessions every morning and evening."}]}', 2),
  ('plans', 'Pick your plan', 'No hidden fees. Prices include GST.', '{}', 3),
  ('about', 'More than a gym', '',
   '{"text":"We started with one rule: every member gets coached, not just checked in. Our trainers track your progress, fix your form and keep you coming back.","image_url":"","stats":[{"value":"2,300+","label":"Members"},{"value":"12","label":"Coaches"},{"value":"6","label":"Activities"}]}', 4),
  ('contact', 'Come say hi', 'Drop in for a free trial session.',
   '{"phone":"+91 98765 43210","email":"hello@yourgym.com","address":"12, Green View Society, Vesu, Surat","map_link":"","hours":"Mon – Sat · 5 AM – 11 PM, Sun · 6 AM – 12 PM"}', 5);

alter table landing_sections enable row level security;
create policy "public reads visible" on landing_sections for select to anon, authenticated using (is_visible or is_admin());
create policy "admin writes" on landing_sections for all to authenticated using (is_admin()) with check (is_admin());

-- Landing images
insert into storage.buckets (id, name, public) values ('site-assets', 'site-assets', true) on conflict (id) do nothing;
create policy "admin upload assets" on storage.objects for insert to authenticated with check (bucket_id = 'site-assets' and is_admin());
create policy "admin update assets" on storage.objects for update to authenticated using (bucket_id = 'site-assets' and is_admin());
create policy "admin delete assets" on storage.objects for delete to authenticated using (bucket_id = 'site-assets' and is_admin());

-- ================= announcements =================
create table notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null default '',
  audience text not null default 'all' check (audience in ('all','user','admin')),
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);
alter table notifications enable row level security;
create policy "admin all" on notifications for all to authenticated using (is_admin()) with check (is_admin());
create policy "members read" on notifications for select to authenticated
  using (is_published and audience in ('all','user') and my_member_id() is not null and module_allowed('notifications','user'));

-- ================= member portal: read own data, only through enabled modules =================
create policy "member reads self" on members for select to authenticated using (id = my_member_id());

create policy "member reads own plans" on memberships for select to authenticated
  using (member_id = my_member_id() and (module_allowed('plans','user') or module_allowed('dashboard','user')));

-- Package names are needed to show any membership; landing shows on-sale plans when Plans is on the landing page.
create policy "read packages" on packages for select to anon, authenticated
  using (auth.uid() is not null or (active and show_on_landing and module_allowed('plans','landing')));

create policy "member reads own invoices" on invoices for select to authenticated
  using (member_id = my_member_id() and module_allowed('invoices','user'));

create policy "member reads own payments" on payments for select to authenticated
  using (module_allowed('invoices','user') and exists (select 1 from invoices i where i.id = invoice_id and i.member_id = my_member_id()));

create policy "member reads own attendance" on attendance for select to authenticated
  using (member_id = my_member_id() and module_allowed('attendance','user'));

-- ================= audit triggers =================
do $$
declare t text;
begin
  foreach t in array array['members','packages','invoices','payments','memberships','expenses','staff',
                           'modules','user_module_access','landing_sections','notifications','app_settings']
  loop
    execute format('create trigger audit after insert or update or delete on %I for each row execute function audit_row()', t);
  end loop;
end $$;
