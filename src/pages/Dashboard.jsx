import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Users, Fingerprint, AlertTriangle, IndianRupee, TrendingUp, UserPlus, CreditCard, ShoppingBag, ArrowRight } from 'lucide-react'
import { supabase, q, qc } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Avatar, Spinner, useUi } from '../components/ui'
import { CategoryBadge } from '../components/badges'
import { inr, isoDate, addDays, fmtDate, fmtTime, daysBetween, greeting } from '../lib/calc'

export default function Dashboard() {
  const { settings } = useApp()
  const { fail } = useUi()
  const nav = useNavigate()
  const [d, setD] = useState(null)
  const today = isoDate()

  useEffect(() => {
    const soon = addDays(today, settings.expiring_days)
    const month = today.slice(0, 7) + '-01'
    const count = (query) => qc(query).then((r) => r.count)
    Promise.all([
      count(supabase.from('members').select('id', { count: 'exact', head: true }).eq('status', 'active')),
      count(supabase.from('member_status').select('id', { count: 'exact', head: true }).eq('status', 'active').gte('end_date', today)),
      count(supabase.from('attendance').select('id', { count: 'exact', head: true }).eq('punch_date', today)),
      q(supabase.from('member_status').select('id, full_name, phone, photo_url, end_date, package_name').eq('status', 'active').gte('end_date', today).lte('end_date', soon).order('end_date').limit(50)),
      q(supabase.from('pnl_remaining').select('remaining')),
      q(supabase.from('pnl_collection').select('amount').eq('paid_on', month)),
      q(supabase.from('attendance').select('id, punch_time, members(id, full_name, photo_url, group_name)').eq('punch_date', today).order('punch_time', { ascending: false }).limit(6)),
      q(supabase.from('invoice_summary').select('id, invoice_no, full_name, description, category, receivable, remaining, invoice_date').order('invoice_no', { ascending: false }).limit(6)),
    ]).then(([members, running, checkins, expiring, dues, coll, recent, invoices]) => setD({
      members, running, checkins, expiring, invoices, recent,
      dues: dues.reduce((s, r) => s + Number(r.remaining), 0),
      collection: coll.reduce((s, r) => s + Number(r.amount), 0),
    })).catch(fail)
  }, [today, settings.expiring_days, fail])

  if (!d) return <Spinner />

  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumb">{fmtDate(today)}</div>
          <h1>{greeting()} 👋</h1>
          <p>Here is what is happening at {settings.gym_name} today.</p>
        </div>
        <div className="row wrap">
          <button className="btn" onClick={() => nav('/admin/invoices?type=store&sale=1')}><ShoppingBag size={16} />Store sale</button>
          <button className="btn" onClick={() => nav('/admin/memberships')}><CreditCard size={16} />Sell membership</button>
          <button className="btn primary" onClick={() => nav('/admin/members?new=1')}><UserPlus size={16} />Add member</button>
        </div>
      </div>

      <div className="stats">
        <Kpi to="/admin/members" icon={Users} tone="orange" label="Active members" value={d.members.toLocaleString('en-IN')} sub={`${d.running.toLocaleString('en-IN')} with a running plan`} />
        <Kpi to="/admin/attendance" icon={Fingerprint} tone="green" label="Check-ins today" value={d.checkins} sub="Live attendance" />
        <Kpi to="/admin/memberships" icon={AlertTriangle} tone="amber" label="Expiring soon" value={d.expiring.length} sub={`Next ${settings.expiring_days} days`} />
        <Kpi to="/admin/invoices" icon={IndianRupee} tone="red" label="Pending dues" value={inr(d.dues)} sub="Unpaid balances" />
        <Kpi to="/admin/reports/profit-loss" icon={TrendingUp} tone="blue" label="Collected this month" value={inr(d.collection)} sub="All payments" />
      </div>

      <div className="dash-grid">
        <div className="stack">
          <div className="card">
            <div className="card-head"><h3>Latest check-ins</h3><Link to="/admin/attendance" className="btn sm ghost">View all <ArrowRight size={14} /></Link></div>
            {d.recent.length === 0 ? <div className="empty">No one has checked in yet today.</div> : d.recent.map((r) => (
              <Link key={r.id} to={`/admin/members/${r.members.id}`} className="list-row">
                <Avatar name={r.members.full_name} src={r.members.photo_url} />
                <div className="grow"><b style={{ fontWeight: 600 }}>{r.members.full_name}</b><div className="muted" style={{ fontSize: 12 }}>{r.members.group_name}</div></div>
                <span className="badge blue">{fmtTime(r.punch_time)}</span>
              </Link>
            ))}
          </div>
          <div className="card">
            <div className="card-head"><h3>Recent invoices</h3><Link to="/admin/invoices" className="btn sm ghost">All invoices <ArrowRight size={14} /></Link></div>
            <div className="table-wrap">
              <table className="tbl">
                <tbody>
                  {d.invoices.length === 0 ? <tr><td className="empty">No invoices yet</td></tr> : d.invoices.map((i) => (
                    <tr key={i.id}>
                      <td className="num"><b>#{i.invoice_no}</b></td>
                      <td><b style={{ fontWeight: 600 }}>{i.full_name}</b><div className="muted" style={{ fontSize: 12 }}>{i.description}</div></td>
                      <td><CategoryBadge category={i.category} /></td>
                      <td className="right num"><b>{inr(i.receivable)}</b>{Number(i.remaining) > 0 && <div style={{ fontSize: 12, color: 'var(--red)' }}>{inr(i.remaining)} due</div>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <div className="card">
          <div className="card-head"><h3>Renewals due</h3><span className="badge amber">{d.expiring.length}</span></div>
          {d.expiring.length === 0 ? <div className="empty">No membership expires in the next {settings.expiring_days} days.</div> : d.expiring.slice(0, 10).map((m) => {
            const left = daysBetween(today, m.end_date)
            return (
              <Link key={m.id} to={`/admin/members/${m.id}`} className="list-row">
                <Avatar name={m.full_name} src={m.photo_url} />
                <div className="grow"><b style={{ fontWeight: 600 }}>{m.full_name}</b><div className="muted" style={{ fontSize: 12 }}>{m.package_name} · {fmtDate(m.end_date)}</div></div>
                <span className="badge amber">{left === 0 ? 'Today' : `${left}d left`}</span>
              </Link>
            )
          })}
        </div>
      </div>
    </>
  )
}

function Kpi({ to, icon: Icon, tone, label, value, sub }) {
  return (
    <Link to={to} className="card stat">
      <div className={`stat-ic bg-${tone}`}><Icon size={20} /></div>
      <div><div className="lbl">{label}</div><div className="val">{value}</div><div className="sub">{sub}</div></div>
    </Link>
  )
}
