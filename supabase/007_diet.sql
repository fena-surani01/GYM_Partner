-- 007: Diet plans. Admin builds templates, assigns them to one or many members; each member gets a notification.
-- Run once in the Supabase SQL Editor after 006.

-- ================= module =================
update modules set sort_order = sort_order + 1
  where sort_order > (select sort_order from modules where key = 'members');
insert into modules (key, name, icon, route, sort_order, show_in_admin, show_in_user, show_on_landing, admin_allowed, user_allowed, landing_allowed, locked)
values ('diet', 'Diet', 'Apple', 'diet', (select sort_order + 1 from modules where key = 'members'), true, true, false, true, true, false, false)
on conflict (key) do nothing;

-- ================= templates =================
create table diet_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  goal text not null default 'fat_loss' check (goal in ('fat_loss','muscle_gain','maintain')),
  food_type text not null default 'veg' check (food_type in ('veg','eggetarian','non_veg','jain')),
  calories int not null default 0 check (calories >= 0),
  protein int not null default 0 check (protein >= 0),
  carbs int not null default 0 check (carbs >= 0),
  fat int not null default 0 check (fat >= 0),
  water_l numeric(3,1) not null default 3 check (water_l >= 0),
  notes text not null default '',
  meals jsonb not null default '[]',   -- [{ name, time 'HH:MM', items: [{ food, qty }] }]
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ================= assigned plans (a copy, so editing a template never changes a member's plan) =================
create table member_diets (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  plan_id uuid references diet_plans(id) on delete set null,
  name text not null,
  goal text not null,
  food_type text not null,
  calories int not null default 0,
  protein int not null default 0,
  carbs int not null default 0,
  fat int not null default 0,
  water_l numeric(3,1) not null default 3,
  notes text not null default '',      -- template notes
  coach_note text not null default '', -- note for this member
  meals jsonb not null default '[]',
  start_date date not null default current_date,
  review_date date,
  status text not null default 'active' check (status in ('active','ended')),
  assigned_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index member_diets_one_active on member_diets (member_id) where status = 'active';
create index member_diets_member on member_diets (member_id, created_at desc);

alter table diet_plans enable row level security;
alter table member_diets enable row level security;
create policy "admin all" on diet_plans for all to authenticated using (is_admin()) with check (is_admin());
create policy "admin all" on member_diets for all to authenticated using (is_admin()) with check (is_admin());
create policy "member reads own diet" on member_diets for select to authenticated
  using (member_id = my_member_id() and module_allowed('diet','user'));

-- ================= personal notifications =================
alter table notifications
  add column member_id uuid references members(id) on delete cascade, -- null = announcement for everyone
  add column link text;
create index notifications_member on notifications (member_id) where member_id is not null;
drop policy "members read" on notifications;
create policy "members read" on notifications for select to authenticated
  using (is_published and audience in ('all','user') and my_member_id() is not null
         and (member_id is null or member_id = my_member_id()) and module_allowed('notifications','user'));

-- ================= assign: one call, all-or-nothing =================
-- Ends each member's current plan, copies the template, and notifies the member. Returns how many were assigned.
create function assign_diet(p_plan uuid, p_members uuid[], p_start date, p_review date, p_note text)
returns int language plpgsql set search_path = public as $$
declare t diet_plans; n int;
begin
  if not is_admin() then raise exception 'Only admins can assign diet plans'; end if;
  select * into t from diet_plans where id = p_plan;
  if not found then raise exception 'Diet plan not found'; end if;

  update member_diets set status = 'ended' where member_id = any(p_members) and status = 'active';

  insert into member_diets (member_id, plan_id, name, goal, food_type, calories, protein, carbs, fat, water_l, notes, coach_note, meals, start_date, review_date)
  select m.id, t.id, t.name, t.goal, t.food_type, t.calories, t.protein, t.carbs, t.fat, t.water_l, t.notes, coalesce(p_note, ''), t.meals,
         coalesce(p_start, current_date), p_review
  from members m where m.id = any(p_members);
  get diagnostics n = row_count;

  insert into notifications (title, body, audience, member_id, link)
  select 'New diet plan: ' || t.name,
         'Your coach assigned you a new diet plan' || case when t.calories > 0 then ' (' || t.calories || ' kcal/day)' else '' end
           || ', starting ' || to_char(coalesce(p_start, current_date), 'DD Mon YYYY') || '.'
           || case when coalesce(p_note, '') <> '' then E'\nCoach note: ' || p_note else '' end,
         'user', m.id, '/portal/diet'
  from members m where m.id = any(p_members);

  return n;
end $$;

create trigger audit after insert or update or delete on diet_plans for each row execute function audit_row();
create trigger audit after insert or update or delete on member_diets for each row execute function audit_row();

-- ================= starter templates =================
insert into diet_plans (name, goal, food_type, calories, protein, carbs, fat, water_l, notes, meals) values
('Lean Cut – Veg', 'fat_loss', 'veg', 1600, 110, 160, 50, 3.5, 'No sugar, no fried food. Walk 8,000 steps a day.', '[
  {"name":"Early morning","time":"06:30","items":[{"food":"Warm water with lemon","qty":"1 glass"},{"food":"Soaked almonds","qty":"6"}]},
  {"name":"Breakfast","time":"08:30","items":[{"food":"Moong dal chilla","qty":"2"},{"food":"Mint curd","qty":"100 g"}]},
  {"name":"Mid-morning","time":"11:00","items":[{"food":"Apple or guava","qty":"1"}]},
  {"name":"Lunch","time":"13:30","items":[{"food":"Multigrain roti","qty":"2"},{"food":"Dal","qty":"1 bowl"},{"food":"Sabzi","qty":"1 bowl"},{"food":"Salad","qty":"1 plate"}]},
  {"name":"Evening snack","time":"17:00","items":[{"food":"Roasted chana","qty":"30 g"},{"food":"Green tea","qty":"1 cup"}]},
  {"name":"Dinner","time":"20:00","items":[{"food":"Paneer bhurji","qty":"100 g"},{"food":"Sautéed vegetables","qty":"1 bowl"}]}
]'),
('Mass Builder – Non-veg', 'muscle_gain', 'non_veg', 2800, 170, 340, 80, 4, 'Eat every 3 hours. Protein within 45 minutes after training.', '[
  {"name":"Breakfast","time":"08:00","items":[{"food":"Whole eggs","qty":"3"},{"food":"Oats with milk","qty":"80 g"},{"food":"Banana","qty":"1"}]},
  {"name":"Mid-morning","time":"11:00","items":[{"food":"Peanut butter toast","qty":"2 slices"}]},
  {"name":"Lunch","time":"13:30","items":[{"food":"Chicken curry","qty":"150 g"},{"food":"Rice","qty":"1.5 cups"},{"food":"Dal","qty":"1 bowl"}]},
  {"name":"Pre-workout","time":"17:00","items":[{"food":"Banana","qty":"2"},{"food":"Black coffee","qty":"1 cup"}]},
  {"name":"Post-workout","time":"19:00","items":[{"food":"Whey protein","qty":"1 scoop"}]},
  {"name":"Dinner","time":"21:00","items":[{"food":"Grilled fish","qty":"150 g"},{"food":"Roti","qty":"3"},{"food":"Salad","qty":"1 plate"}]}
]'),
('Daily Balance – Jain', 'maintain', 'jain', 2000, 90, 250, 65, 3, 'No onion, garlic or root vegetables. Dinner before sunset.', '[
  {"name":"Breakfast","time":"08:00","items":[{"food":"Poha with peanuts","qty":"1 plate"},{"food":"Buttermilk","qty":"1 glass"}]},
  {"name":"Mid-morning","time":"11:00","items":[{"food":"Seasonal fruit","qty":"1 bowl"}]},
  {"name":"Lunch","time":"13:00","items":[{"food":"Roti","qty":"3"},{"food":"Tuvar dal","qty":"1 bowl"},{"food":"Bhindi sabzi","qty":"1 bowl"}]},
  {"name":"Evening snack","time":"16:30","items":[{"food":"Makhana","qty":"30 g"}]},
  {"name":"Dinner","time":"18:30","items":[{"food":"Khichdi","qty":"1 bowl"},{"food":"Kadhi","qty":"1 bowl"}]}
]');
