-- 008: unread notification count in the member portal menu. Run once after 007.

-- When the user last opened their notifications; anything newer is "unread".
alter table profiles add column notifications_seen_at timestamptz;

-- Users may only touch this one field on their own row, through this function (same pattern as touch_login).
create function mark_notifications_seen() returns void
language sql security definer set search_path = public as $$
  update profiles set notifications_seen_at = now() where id = auth.uid()
$$;

-- Push new notifications to open portals instantly (RLS still decides who receives which row).
do $$ begin
  alter publication supabase_realtime add table notifications;
exception when duplicate_object then null;
end $$;
