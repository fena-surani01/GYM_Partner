import { Link } from 'react-router-dom'
import { Megaphone, AlertTriangle, IndianRupee, Salad, ArrowRight } from 'lucide-react'
import { supabase, q } from '../../lib/supabase'
import { useApp } from '../../lib/app'
import { Spinner } from '../../components/ui'
import { usePortal } from './usePortal'
import { markNotificationsSeen } from '../../lib/unread'
import { isoDate, fmtDate, inr, expiryState } from '../../lib/calc'

// Gym announcements plus personal alerts worked out from the member's own plan and dues.
export default function MyNotifications() {
  const { settings, canSee, profile } = useApp()
  const d = usePortal(async (id) => {
    const seenAt = await markNotificationsSeen(profile.id) // opening this page clears the menu count
    const [news, me] = await Promise.all([
      q(supabase.from('notifications').select('*').order('created_at', { ascending: false })),
      q(supabase.from('member_status').select('end_date, due, due_date').eq('id', id).maybeSingle()),
    ])
    return { news, me, seenAt }
  })
  if (!d) return <Spinner />
  const news = d.news || []
  const alerts = []
  if (d.me) {
    const s = expiryState(d.me.end_date, isoDate(), settings.expiring_days)
    if (s.state === 'expiring') alerts.push({ icon: AlertTriangle, tone: 'amber', title: `Plan ends in ${s.days} day(s)`, body: `Your membership ends on ${fmtDate(d.me.end_date)}. Renew at the front desk.` })
    if (s.state === 'expired') alerts.push({ icon: AlertTriangle, tone: 'red', title: 'Plan expired', body: `Your membership ended on ${fmtDate(d.me.end_date)}.` })
    if (canSee('invoices', 'user') && Number(d.me.due) > 0) alerts.push({ icon: IndianRupee, tone: 'red', title: `Balance due ${inr(d.me.due)}`, body: d.me.due_date ? `Please pay by ${fmtDate(d.me.due_date)}.` : 'Please clear it at the front desk.' })
  }
  return (
    <>
      <div className="page-head"><div><span className="kicker">Notifications</span><h1>Updates</h1></div></div>
      <div className="stack">
        {alerts.map((a) => <div key={a.title} className={`alert ${a.tone}`}><a.icon size={18} /><div><b>{a.title}</b><div>{a.body}</div></div></div>)}
        <div className="card">
          {news.length === 0 ? <div className="empty">No announcements yet.</div> : news.map((n) => (
            <div key={n.id} className="list-row" style={{ alignItems: 'flex-start' }}>
              <div className={`stat-ic ${n.member_id ? 'bg-green' : 'volt'}`} style={{ width: 38, height: 38 }}>{n.member_id ? <Salad size={17} /> : <Megaphone size={17} />}</div>
              <div className="grow">
                <b>{n.title}</b>{(!d.seenAt || new Date(n.created_at) > new Date(d.seenAt)) && <span className="badge orange" style={{ marginLeft: 8 }}>New</span>}<div className="muted" style={{ marginTop: 4, lineHeight: 1.6, whiteSpace: 'pre-line' }}>{n.body}</div>
                {n.link && <Link to={n.link} className="btn sm" style={{ marginTop: 10 }}>Open <ArrowRight size={14} /></Link>}
              </div>
              <span className="faint" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{fmtDate(n.created_at.slice(0, 10))}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
