-- Allow several visits per member per day (IN → OUT → IN again). Run once, after 005_logo_checkout.sql.
alter table attendance drop constraint if exists attendance_member_id_punch_date_key;
create index if not exists attendance_member_day_idx on attendance (member_id, punch_date);
