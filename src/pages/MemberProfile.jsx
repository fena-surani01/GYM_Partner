import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, CreditCard, Fingerprint, MessageCircle, IndianRupee, Printer, LogOut } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Avatar, Spinner, EmptyRow, useUi } from '../components/ui'
import { ExpiryBadge, GenderIcon, InvoiceStatus, CategoryBadge } from '../components/badges'
import MemberForm from '../components/MemberForm'
import SellMembership from '../components/SellMembership'
import PaymentModal from '../components/PaymentModal'
import { checkIn, checkOut } from '../lib/checkin'
import { fmtDate, fmtTime, inr, isoDate } from '../lib/calc'

export default function MemberProfile() {
  const { id } = useParams()
  const nav = useNavigate()
  const { settings } = useApp()
  const ui = useUi()
  const [m, setM] = useState(null)
  const [plans, setPlans] = useState([])
  const [invoices, setInvoices] = useState([])
  const [visits, setVisits] = useState([])
  const [tab, setTab] = useState('plans')
  const [modal, setModal] = useState(null)
  const today = isoDate()

  const load = useCallback(async () => {
    try {
      const [mm, p, inv, att] = await Promise.all([
        q(supabase.from('member_status').select('*').eq('id', id).maybeSingle()),
        q(supabase.from('memberships').select('*, packages(name, plan_type, duration_days)').eq('member_id', id).order('start_date', { ascending: false })),
        q(supabase.from('invoice_summary').select('*').eq('member_id', id).order('invoice_no', { ascending: false })),
        q(supabase.from('attendance').select('*').eq('member_id', id).order('punch_date', { ascending: false }).limit(60)),
      ])
      if (!mm) return nav('/admin/members', { replace: true })
      setM(mm); setPlans(p); setInvoices(inv); setVisits(att)
    } catch (e) { ui.fail(e) }
  }, [id, nav, ui])

  useEffect(() => { load() }, [load])
  if (!m) return <Spinner />

  const openVisit = visits.find((v) => v.punch_date === today && !v.punch_out) // inside the gym right now
  const doGate = async () => {
    try {
      const done = openVisit ? await checkOut(openVisit, m.full_name, ui.toast) : await checkIn(m, { ...ui, expiringDays: settings.expiring_days })
      if (done) load()
    } catch (e) { ui.fail(e) }
  }
  const wa = `https://wa.me/${m.phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}`
  const visitsThisMonth = visits.filter((v) => v.punch_date.slice(0, 7) === today.slice(0, 7)).length

  return (
    <>
      <div className="page-head">
        <div className="row">
          <button className="act" onClick={() => nav(-1)} aria-label="Back"><ArrowLeft size={18} /></button>
          <div><div className="crumb">Member #{m.member_no}</div><h1>{m.full_name}</h1></div>
        </div>
        <div className="row wrap">
          {/* WhatsApp hidden for now; will be enabled later. */}
          {/* <a className="btn" href={wa} target="_blank" rel="noreferrer"><MessageCircle size={16} />WhatsApp</a> */}
          <button className={`btn ${openVisit ? 'dark' : ''}`} onClick={doGate}>{openVisit ? <><LogOut size={16} />Check out</> : <><Fingerprint size={16} />Check in</>}</button>
          <button className="btn" onClick={() => setModal({ type: 'edit' })}><Pencil size={16} />Edit</button>
          <button className="btn primary" onClick={() => setModal({ type: 'sell' })}><CreditCard size={16} />{m.end_date ? 'Renew / Upgrade' : 'New membership'}</button>
        </div>
      </div>

      <div className="profile-grid">
        <div className="card">
          <div className="hero-band" />
          <div style={{ padding: '0 18px 18px', marginTop: -38 }}>
            <Avatar name={m.full_name} src={m.photo_url} size="lg" />
            <div className="row" style={{ marginTop: 10, gap: 8 }}>
              <h3 style={{ fontSize: 18 }}>{m.full_name}</h3><GenderIcon gender={m.gender} />
            </div>
            <div className="row wrap" style={{ gap: 6, margin: '8px 0 16px' }}>
              <span className={`badge ${m.status === 'active' ? 'green' : 'gray'}`}>{m.status === 'active' ? 'Active' : 'Inactive'}</span>
              <span className="chip">{m.group_name}</span>
            </div>
            <dl className="kv">
              <dt>Phone</dt><dd>{m.phone}</dd>
              <dt>Email</dt><dd>{m.email || '—'}</dd>
              <dt>Bio ID</dt><dd>{m.bio_id || '—'}</dd>
              <dt>Date of birth</dt><dd>{fmtDate(m.dob)}</dd>
              <dt>Joined</dt><dd>{fmtDate(m.joined_on)}</dd>
              <dt>Address</dt><dd>{m.address || '—'}</dd>
            </dl>
          </div>
        </div>

        <div className="stack">
          <div className="stats" style={{ marginBottom: 0 }}>
            <div className="card stat"><div className="stat-ic bg-violet"><CreditCard size={20} /></div>
              <div><div className="lbl">Current plan</div><div className="val" style={{ fontSize: 16 }}>{m.package_name || 'None'}</div>
                <div style={{ marginTop: 6 }}><ExpiryBadge endDate={m.end_date} onDate={today} expiringDays={settings.expiring_days} /></div></div></div>
            <div className="card stat"><div className="stat-ic bg-red"><IndianRupee size={20} /></div>
              <div><div className="lbl">Pending dues</div><div className="val" style={{ color: Number(m.due) > 0 ? 'var(--red)' : undefined }}>{inr(m.due)}</div>
                <div className="sub">{m.due_date ? `Due ${fmtDate(m.due_date)}` : 'All clear'}</div></div></div>
            <div className="card stat"><div className="stat-ic bg-green"><Fingerprint size={20} /></div>
              <div><div className="lbl">Visits this month</div><div className="val">{visitsThisMonth}</div>
                <div className="sub">Last: {visits[0] ? fmtDate(visits[0].punch_date) : 'never'}</div></div></div>
          </div>

          <div className="card">
            <div className="card-head">
              <div className="tabs">
                {[['plans', 'Memberships', plans.length], ['invoices', 'Invoices', invoices.length], ['visits', 'Attendance', visits.length]].map(([k, t, c]) => (
                  <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{t}<span className="cnt">{c}</span></button>
                ))}
              </div>
            </div>
            <div className="table-wrap">
              {tab === 'plans' && (
                <table className="tbl">
                  <thead><tr><th>Package</th><th>Type</th><th>Start</th><th>End</th><th>Status</th></tr></thead>
                  <tbody>
                    {plans.length === 0 ? <EmptyRow cols={5} text="No memberships yet" /> : plans.map((p) => (
                      <tr key={p.id}>
                        <td><b>{p.packages?.name}</b> {p.packages?.plan_type === 'pt' && <span className="badge orange">PT</span>}</td>
                        <td style={{ textTransform: 'capitalize' }}>{p.kind}</td>
                        <td>{fmtDate(p.start_date)}</td><td>{fmtDate(p.end_date)}</td>
                        <td>{p.status === 'cancelled' ? <span className="badge gray">Cancelled</span>
                          : p.start_date > today ? <span className="badge blue">Upcoming</span>
                          : <ExpiryBadge endDate={p.end_date} onDate={today} expiringDays={settings.expiring_days} />}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {tab === 'invoices' && (
                <table className="tbl">
                  <thead><tr><th>#</th><th>Date</th><th>Category</th><th>Description</th><th className="right">Total</th><th className="right">Remaining</th><th>Status</th><th className="right">Actions</th></tr></thead>
                  <tbody>
                    {invoices.length === 0 ? <EmptyRow cols={8} text="No invoices yet" /> : invoices.map((i) => (
                      <tr key={i.id}>
                        <td className="num"><b>{i.invoice_no}</b></td><td>{fmtDate(i.invoice_date)}</td>
                        <td><CategoryBadge category={i.category} /></td><td>{i.description}</td>
                        <td className="right num">{inr(i.receivable)}</td>
                        <td className="right num" style={{ color: Number(i.remaining) > 0 ? 'var(--red)' : undefined }}>{inr(i.remaining)}</td>
                        <td><InvoiceStatus status={i.status} /></td>
                        <td className="right">
                          {Number(i.remaining) > 0 && i.status !== 'discontinued' && <button className="act green" title="Collect payment" onClick={() => setModal({ type: 'pay', invoice: i })}><IndianRupee size={15} /></button>}
                          <a className="act" title="Print" href={`/admin/invoices/${i.id}/print`} target="_blank" rel="noreferrer"><Printer size={15} /></a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {tab === 'visits' && (
                <table className="tbl">
                  <thead><tr><th>Date</th><th>Punch in</th><th>Source</th></tr></thead>
                  <tbody>
                    {visits.length === 0 ? <EmptyRow cols={3} text="No visits recorded" /> : visits.map((v) => (
                      <tr key={v.id}><td>{fmtDate(v.punch_date)}</td><td>{fmtTime(v.punch_time)}</td>
                        <td><span className={`badge ${v.source === 'bio' ? 'violet' : 'gray'}`}>{v.source === 'bio' ? 'Biometric' : 'Manual'}</span></td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>

      {modal?.type === 'edit' && <MemberForm member={m} onClose={() => setModal(null)} onSaved={load} />}
      {modal?.type === 'sell' && <SellMembership member={m} onClose={() => setModal(null)} onDone={load} />}
      {modal?.type === 'pay' && <PaymentModal invoice={modal.invoice} onClose={() => setModal(null)} onDone={load} />}
    </>
  )
}
