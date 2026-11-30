import { supabase, q } from './supabase'
import { isoDate, nowTime, expiryState, inr, fmtTime, stayLength } from './calc'

// Check a member in for today. `m` is a member_status row. Returns true if a punch was saved.
// Rules: inactive members are blocked; expired / no plan / dues need staff confirmation; several visits a day are fine.
export async function checkIn(m, { confirm, toast, expiringDays }) {
  const today = isoDate()
  // Already inside (IN today, not OUT yet)? The same action checks them out instead.
  const open = (await q(supabase.from('attendance').select('*').eq('member_id', m.id).eq('punch_date', today).is('punch_out', null).limit(1)))[0]
  if (open) {
    if (await confirm({ title: 'Mark OUT?', message: `${m.full_name} is inside since ${fmtTime(open.punch_time)}. Check them out now?`, okText: 'Mark out' })) return checkOut(open, m.full_name, toast)
    return false
  }
  if (m.status !== 'active') {
    toast(`${m.full_name} is marked Inactive. Activate the member first.`, 'error')
    return false
  }
  const { state, days } = expiryState(m.end_date, today, expiringDays)
  const issues = []
  if (state === 'none') issues.push('has no membership')
  if (state === 'expired') issues.push(`membership expired ${-days} day(s) ago`)
  if (Number(m.due) > 0) issues.push(`has pending dues of ${inr(m.due)}`)
  if (issues.length) {
    const ok = await confirm({ title: 'Allow entry?', message: `${m.full_name} ${issues.join(' and ')}. Mark attendance anyway?`, okText: 'Allow entry' })
    if (!ok) return false
  }
  const { error } = await supabase.from('attendance').insert({ member_id: m.id, punch_date: today, punch_time: nowTime(), source: 'manual' })
  if (error?.code === '23505') {
    toast('Only one visit per day is allowed until supabase/006_multi_visits.sql is run in Supabase.', 'error', 8000)
    return false
  }
  if (error) throw error
  notifyAttendance()
  toast(state === 'expiring' ? `${m.full_name} checked in · membership expires in ${days} day(s)` : `${m.full_name} checked in`, state === 'expiring' ? 'warn' : 'success')
  return true
}

// Record check-out time for an attendance row. Returns true when saved.
export async function checkOut(row, name, toast) {
  const out = nowTime()
  await q(supabase.from('attendance').update({ punch_out: out }).eq('id', row.id))
  notifyAttendance()
  toast(`${name} checked out · stayed ${stayLength(row.punch_time, out)}`)
  return true
}

// Tell the top bar (and any open lists) that today's attendance changed.
export const ATTENDANCE_EVENT = 'attendance:changed'
export const notifyAttendance = () => window.dispatchEvent(new Event(ATTENDANCE_EVENT))

export const findMember = (text) => {
  const t = text.trim().replace(/[,()%]/g, '')
  const ors = [`phone.eq.${t}`, `phone.eq.+91${t}`, `bio_id.eq.${t}`]
  if (/^\d{1,7}$/.test(t)) ors.push(`member_no.eq.${t}`)
  return q(supabase.from('member_status').select('*').or(ors.join(',')).limit(1)).then((r) => r[0] || null)
}
