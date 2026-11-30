-- Email settings edited in Admin → Settings → Email. Run once, after 003_portals.sql.
-- Read by server/index.js (secret key) and by admins only; never public.
create table mail_settings (
  id int primary key default 1 check (id = 1),
  smtp_user text,
  smtp_pass text,
  from_name text,
  smtp_host text not null default 'smtp.gmail.com',
  smtp_port int not null default 465,
  updated_at timestamptz not null default now()
);
insert into mail_settings (id) values (1);

alter table mail_settings enable row level security;
create policy "admin all" on mail_settings for all to authenticated using (is_admin()) with check (is_admin());
