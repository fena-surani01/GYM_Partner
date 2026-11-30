-- Gym logo (Admin → Settings → Gym Settings) and attendance check-out time. Run once, after 004_mail.sql.
alter table app_settings add column if not exists logo_url text;
alter table attendance add column if not exists punch_out time;
