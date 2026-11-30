-- Gym management schema. Run once in Supabase: SQL Editor > New query > paste > Run.
-- Safe to re-run only on an empty project (it creates tables, it does not migrate).

-- ---------- settings (single row) ----------
create table app_settings (
  id int primary key default 1 check (id = 1),
  gym_name text not null default 'My Fitness Club',
  gst_percent numeric(5,2) not null default 18,
  expiring_days int not null default 7,
  currency_symbol text not null default '₹'
);
insert into app_settings (id) values (1);

-- ---------- staff / trainers ----------
create table staff (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  role text not null default 'trainer' check (role in ('trainer','staff','manager')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- members ----------
create table members (
  id uuid primary key default gen_random_uuid(),
  member_no int generated always as identity unique,
  full_name text not null,
  phone text not null unique,
  email text,
  gender text not null default 'male' check (gender in ('male','female','other')),
  dob date,
  address text,
  group_name text not null default 'Gym',
  photo_url text,
  bio_id text unique,
  status text not null default 'active' check (status in ('active','inactive')),
  joined_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index members_name_idx on members (lower(full_name));

-- ---------- packages (plans for sale) ----------
create table packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  activity text not null default 'Gym',
  duration_days int not null check (duration_days > 0),
  price numeric(12,2) not null check (price >= 0), -- GST-inclusive selling price
  plan_type text not null default 'basic' check (plan_type in ('basic','pt')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- invoices ----------
create table invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no int generated always as identity unique,
  member_id uuid not null references members(id) on delete cascade,
  category text not null check (category in ('membership','store','registration')),
  description text not null,
  invoice_date date not null default current_date,
  due_date date,
  price numeric(12,2) not null check (price >= 0), -- ex-GST
  discount numeric(12,2) not null default 0 check (discount >= 0),
  past_credit numeric(12,2) not null default 0 check (past_credit >= 0),
  gst_percent numeric(5,2) not null default 18,
  receivable numeric(12,2) generated always as
    (round(greatest(price - discount - past_credit, 0) * (1 + gst_percent / 100), 0)) stored, -- whole rupees
  status text not null default 'pending' check (status in ('pending','approved','discontinued')),
  staff_id uuid references staff(id) on delete set null,
  created_at timestamptz not null default now()
);
create index invoices_date_idx on invoices (invoice_date);

-- ---------- payments ----------
create table payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoices(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  paid_on date not null default current_date,
  method text not null default 'cash' check (method in ('cash','upi','card','bank')),
  note text,
  created_at timestamptz not null default now()
);
create index payments_date_idx on payments (paid_on);

-- ---------- memberships (member <-> package) ----------
create table memberships (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  package_id uuid not null references packages(id),
  kind text not null default 'new' check (kind in ('new','renewed','upgraded')),
  start_date date not null,
  end_date date not null,
  status text not null default 'active' check (status in ('active','cancelled')),
  invoice_id uuid references invoices(id) on delete set null,
  staff_id uuid references staff(id) on delete set null,
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create index memberships_member_idx on memberships (member_id, end_date desc);

-- ---------- attendance ----------
create table attendance (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  punch_date date not null default current_date,
  punch_time time not null default localtime,
  source text not null default 'manual' check (source in ('bio','manual')),
  created_at timestamptz not null default now(),
  unique (member_id, punch_date)
);

-- ---------- expenses ----------
create table expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  category text not null,
  amount numeric(12,2) not null check (amount > 0),
  note text,
  created_at timestamptz not null default now()
);

-- ---------- views (security_invoker so RLS applies) ----------
create view invoice_summary with (security_invoker = true) as
select i.*,
       m.full_name, m.phone, m.member_no,
       coalesce(p.received, 0)::numeric(12,2) as received,
       greatest(i.receivable - coalesce(p.received, 0), 0)::numeric(12,2) as remaining
from invoices i
join members m on m.id = i.member_id
left join (select invoice_id, sum(amount) received from payments group by invoice_id) p
  on p.invoice_id = i.id;

create view member_status with (security_invoker = true) as
select m.*,
       lm.package_name, lm.plan_type, lm.start_date, lm.end_date,
       coalesce(d.due, 0)::numeric(12,2) as due,
       d.due_date
from members m
left join lateral (
  select pk.name as package_name, pk.plan_type, ms.start_date, ms.end_date
  from memberships ms join packages pk on pk.id = ms.package_id
  where ms.member_id = m.id and ms.status = 'active'
  order by ms.end_date desc limit 1
) lm on true
left join lateral (
  select sum(s.remaining) as due,
         min(coalesce(s.due_date, s.invoice_date)) filter (where s.remaining > 0) as due_date
  from invoice_summary s
  where s.member_id = m.id and s.status <> 'discontinued'
) d on true;

-- one row per payment, labelled with its P&L collection source
create view collection_lines with (security_invoker = true) as
select pay.id, pay.paid_on, pay.amount, i.staff_id,
       case
         when i.category = 'store' then 'Store Sales'
         when i.category = 'registration' then 'Registration Fees'
         else (case coalesce(ms.kind, 'new')
                 when 'new' then 'New Membership'
                 when 'renewed' then 'Renewed'
                 else 'Upgraded' end)
              || (case when pk.plan_type = 'pt' then ' (PT)' else ' (Basic)' end)
       end as source
from payments pay
join invoices i on i.id = pay.invoice_id
left join memberships ms on ms.invoice_id = i.id
left join packages pk on pk.id = ms.package_id
where i.status <> 'discontinued';

-- monthly P&L aggregates (one row per month/source/staff) so reports never hit the 1000-row API cap
create view pnl_collection with (security_invoker = true) as
select date_trunc('month', paid_on)::date as paid_on, source, staff_id, sum(amount)::numeric(14,2) as amount
from collection_lines group by 1, 2, 3;

create view pnl_remaining with (security_invoker = true) as
select date_trunc('month', invoice_date)::date as invoice_date, staff_id, sum(remaining)::numeric(14,2) as remaining
from invoice_summary where status <> 'discontinued' and remaining > 0 group by 1, 2;

create view pnl_expense with (security_invoker = true) as
select date_trunc('month', expense_date)::date as expense_date, sum(amount)::numeric(14,2) as amount
from expenses group by 1;

-- ---------- row level security: signed-in staff only ----------
do $$
declare t text;
begin
  foreach t in array array['app_settings','staff','members','packages','invoices',
                           'payments','memberships','attendance','expenses']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "auth all" on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- ---------- storage bucket for member photos ----------
insert into storage.buckets (id, name, public) values ('member-photos', 'member-photos', true)
on conflict (id) do nothing;
create policy "auth upload photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'member-photos');
create policy "auth update photos" on storage.objects for update to authenticated
  using (bucket_id = 'member-photos');
create policy "auth delete photos" on storage.objects for delete to authenticated
  using (bucket_id = 'member-photos');

-- ---------- starter packages (edit freely in the app) ----------
insert into packages (name, activity, duration_days, price, plan_type) values
  ('GYM 1 MONTH',              'Gym',          30,   2000, 'basic'),
  ('GYM 3 MONTH',              'Gym',          90,   5000, 'basic'),
  ('GYM 1 YEAR',               'Gym',          365, 15000, 'basic'),
  ('PERSONAL TRAINING 1 MONTH','Gym',          30,   8000, 'pt'),
  ('SWIMMING 3 MONTH',         'Swimming',     90,   8000, 'basic'),
  ('SWIMMING 6 MONTH',         'Swimming',     180, 11000, 'basic'),
  ('SWIMMING 1 YEAR',          'Swimming',     365, 17700, 'basic'),
  ('BADMINTON 1 YEAR',         'Badminton',    365, 30000, 'basic'),
  ('YOGA 3 MONTH',             'Yoga',         90,   5000, 'basic'),
  ('ZUMBA AEROBICS 3 MONTH',   'Aerobics',     90,   5000, 'basic'),
  ('TABLE TENNIS 6 MONTH',     'Table Tennis', 180,  7000, 'basic'),
  ('FAMILY MEMBERSHIP 1 YEAR', 'Gym',          365, 71000, 'basic');
