import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { supabase } from './supabase'

export const NOTIFS_SEEN = 'notifications:seen'

// Notifications newer than the time this user last opened the Notifications page. RLS limits the count to rows they may see.
// Updates live (realtime insert), on page change, and right after the page is opened.
export function useUnread(userId, enabled) {
  const [count, setCount] = useState(0)
  const { pathname } = useLocation()

  const load = useCallback(async () => {
    if (!enabled || !userId) return setCount(0)
    const me = await supabase.from('profiles').select('notifications_seen_at').eq('id', userId).maybeSingle()
    if (me.error) return setCount(0) // 008_unread.sql not run yet: show nothing rather than a wrong number
    let query = supabase.from('notifications').select('id', { count: 'exact', head: true })
    if (me.data?.notifications_seen_at) query = query.gt('created_at', me.data.notifications_seen_at)
    const { count: n, error } = await query
    if (!error) setCount(n || 0)
  }, [userId, enabled])

  useEffect(() => { load() }, [load, pathname])
  useEffect(() => {
    if (!enabled || !userId) return
    const channel = supabase.channel(`notifications-${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, load)
      .subscribe()
    window.addEventListener(NOTIFS_SEEN, load)
    const t = setInterval(load, 120000) // fallback if realtime is off
    return () => { supabase.removeChannel(channel); window.removeEventListener(NOTIFS_SEEN, load); clearInterval(t) }
  }, [load, enabled, userId])

  return count
}

// Call when the user opens their notifications. Returns the previous "seen" time so the page can mark what is new.
export async function markNotificationsSeen(userId) {
  const { data } = await supabase.from('profiles').select('notifications_seen_at').eq('id', userId).maybeSingle()
  await supabase.rpc('mark_notifications_seen')
  window.dispatchEvent(new Event(NOTIFS_SEEN))
  return data?.notifications_seen_at ?? null
}
