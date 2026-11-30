import { Link } from 'react-router-dom'
import { Flame, IndianRupee, CalendarCheck, Megaphone, ArrowRight } from 'lucide-react'
import { supabase, q } from '../../lib/supabase'
import { useApp } from '../../lib/app'
import { Spinner } from '../../components/ui'
import { usePortal } from './usePortal'
import Unlinked from './Unlinked'
import { isoDate, fmtDate, inr, daysBetween, expiryState, visitStreak } from '../../lib/calc'

export default function PortalDashboard() {
  const { settings, canSee, profile } = useApp()
  const today = isoDate()
  const showDues = canSee('invoices', 'user')
  const showVisits = canSee('attendance', 'user')
  const showNews = canSee('notifications', 'user')

  const d = usePortal(async (id) => {
    const [me, visits, news] = await Promise.all([
      q(supabase.from('member_status').select('*').eq('id', id).maybeSingle()),
      showVisits ? q(supabase.from('attendance').select('punch_date').eq('member_id', id).gte('punch_date', `${today.slice(0, 4)}-01-01`).order('punch_date', { ascending: false })) : [],
      showNews ? q(supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(3)) : [],
    ])
    return { me, visits: visits.map((v) => v.punch_date), news }
  })

  if (!d) return <Spinner />
  if (d.unlinked) return <Unlinked />
  const { me, visits, news } = d
  if (!me) return <Unlinked />

  const state = expiryState(me.end_date, today, settings.expiring_days)
  const total = me.start_date && me.end_date ? daysBetween(me.start_date, me.end_date) + 1 : 0
  const used = me.start_date ? Math.min(Math.max(daysBetween(me.start_date, today) + 1, 0), total) : 0
  const thisMonth = visits.filter((v) => v.startsWith(today.slice(0, 7))).length
  const streak = visitStreak(visits, today)

  return (
    <>
      <div className="page-head">
        <div><span className="kicker">Member portal</span><h1>Hey {profile.full_name.split(' ')[0]}, ready to train?</h1></div>
      </div>

      <div className="pass">
        <div className="pass-main">
          <div className="pass-top"><span>{settings.gym_name}</span><span>MEMBER #{me.member_no}</span></div>
          <div className="pass-name">{me.full_name}</div>
          <div className="pass-plan">{me.package_name || 'No active plan'}</div>
          {me.end_date && (
            <>
              <div className="pass-bar"><i style={{ width: `${total ? (used / total) * 100 : 0}%` }} /></div>
              <div className="pass-dates"><span>{fmtDate(me.start_date)}</span><span>{fmtDate(me.end_date)}</span></div>
            </>
          )}
        </div>
        <div className={`pass-stub ${state.state}`}>
          <div className="pass-days">{state.state === 'none' ? '—' : Math.max(state.days, 0)}</div>
          <div className="pass-label">{state.state === 'expired' ? 'Expired' : state.state === 'none' ? 'No plan' : 'Days left'}</div>
          <div className="pass-code" aria-hidden="true" />
        </div>
      </div>
      {state.state === 'expiring' && <div className="alert amber" style={{ marginTop: 14 }}>Your plan ends on {fmtDate(me.end_date)}. Renew at the front desk to keep training without a break.</div>}
      {state.state === 'expired' && <div className="alert red" style={{ marginTop: 14 }}>Your plan expired on {fmtDate(me.end_date)}. Visit the front desk to renew.</div>}

      <div className="stats" style={{ marginTop: 20 }}>
        {showVisits && <div className="card stat"><div className="stat-ic volt"><CalendarCheck size={20} /></div><div><div className="lbl">Visits this month</div><div className="val">{thisMonth}</div></div></div>}
        {showVisits && <div className="card stat"><div className="stat-ic bg-orange"><Flame size={20} /></div><div><div className="lbl">Current streak</div><div className="val">{streak} {streak === 1 ? 'day' : 'days'}</div></div></div>}
        {showDues && <div className="card stat"><div className="stat-ic bg-red"><IndianRupee size={20} /></div><div><div className="lbl">Pending dues</div><div className="val">{inr(me.due)}</div>{me.due_date && <div className="sub">Due {fmtDate(me.due_date)}</div>}</div></div>}
      </div>

      {showNews && (
        <div className="card">
          <div className="card-head"><h3>From the gym</h3><Link to="/portal/notifications" className="btn sm ghost">All <ArrowRight size={14} /></Link></div>
          {news.length === 0 ? <div className="empty">No announcements right now.</div> : news.map((n) => (
            <div key={n.id} className="list-row"><Megaphone size={18} className="faint" /><div className="grow"><b>{n.title}</b><div className="muted" style={{ fontSize: 13 }}>{n.body}</div></div><span className="faint" style={{ fontSize: 12 }}>{fmtDate(n.created_at.slice(0, 10))}</span></div>
          ))}
        </div>
      )}
    </>
  )
}
