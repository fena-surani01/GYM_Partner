import { Check, Star } from 'lucide-react'
import { supabase, q } from '../../lib/supabase'
import { useApp } from '../../lib/app'
import { Spinner, EmptyRow } from '../../components/ui'
import { ExpiryBadge } from '../../components/badges'
import { usePortal } from './usePortal'
import Unlinked from './Unlinked'
import { isoDate, fmtDate, inr } from '../../lib/calc'

export default function MyPlans() {
  const { settings } = useApp()
  const today = isoDate()
  const d = usePortal(async (id) => {
    const [mine, offers] = await Promise.all([
      q(supabase.from('memberships').select('*, packages(name, plan_type, duration_days)').eq('member_id', id).order('start_date', { ascending: false })),
      q(supabase.from('packages').select('*').eq('active', true).eq('show_on_landing', true).order('price')),
    ])
    return { mine, offers }
  })
  if (!d) return <Spinner />
  if (d.unlinked) return <Unlinked />

  return (
    <>
      <div className="page-head"><div><span className="kicker">Plans</span><h1>My memberships</h1></div></div>
      <div className="card">
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Plan</th><th>Type</th><th>Start</th><th>End</th><th>Status</th></tr></thead>
            <tbody>
              {d.mine.length === 0 ? <EmptyRow cols={5} text="No memberships yet" /> : d.mine.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.packages?.name}</b> {p.packages?.plan_type === 'pt' && <span className="badge orange">PT</span>}</td>
                  <td style={{ textTransform: 'capitalize' }}>{p.kind}</td>
                  <td>{fmtDate(p.start_date)}</td><td>{fmtDate(p.end_date)}</td>
                  <td>{p.status === 'cancelled' ? <span className="badge gray">Cancelled</span> : p.start_date > today ? <span className="badge blue">Upcoming</span> : <ExpiryBadge endDate={p.end_date} onDate={today} expiringDays={settings.expiring_days} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <h2 className="section-title">Renew or upgrade</h2>
      <p className="muted" style={{ marginTop: -8 }}>Ask at the front desk to switch to any of these plans.</p>
      <div className="plan-grid">
        {d.offers.map((p) => (
          <div key={p.id} className={`plan-card ${p.is_highlight ? 'hot' : ''}`}>
            {p.is_highlight && <span className="plan-flag"><Star size={12} />Most popular</span>}
            <div className="plan-name">{p.name}</div>
            <div className="plan-price">{inr(p.price)}<small>/ {p.duration_days} days</small></div>
            <ul>{(p.features || []).map((f) => <li key={f}><Check size={15} />{f}</li>)}</ul>
          </div>
        ))}
      </div>
    </>
  )
}
