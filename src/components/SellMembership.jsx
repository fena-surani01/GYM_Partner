import { useEffect, useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Modal, Field, useUi } from './ui'
import { inr, inr2, exGst, receivable, isoDate, addDays, membershipDates, fmtDate, round2 } from '../lib/calc'

const METHODS = ['cash', 'upi', 'card', 'bank']

// New / renew / upgrade a membership for one member. Creates invoice + membership + payment.
export default function SellMembership({ member, onClose, onDone }) {
  const { packages, staff, settings } = useApp()
  const { toast, fail } = useUi()
  const today = isoDate()
  const [history, setHistory] = useState(null)
  const [busy, setBusy] = useState(false)
  const [f, setF] = useState({
    package_id: '', kind: 'new', start: today, discount: 0, past_credit: 0, reg_fee: 0,
    paid: '', method: 'cash', due_date: addDays(today, 7), staff_id: '',
  })
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const active = packages.filter((p) => p.active)
  const pkg = packages.find((p) => p.id === f.package_id)

  // Load membership history to pick new vs renewal and the start date.
  useEffect(() => {
    q(supabase.from('memberships').select('id, end_date, status').eq('member_id', member.id).eq('status', 'active').order('end_date', { ascending: false }))
      .then((h) => {
        setHistory(h)
        setF((x) => ({ ...x, kind: h.length ? 'renewed' : 'new' }))
      }).catch(fail)
  }, [member.id, fail])

  const currentEnd = history?.[0]?.end_date || null

  // Recompute start date when kind changes: renewals continue after current plan, upgrades start today.
  useEffect(() => {
    if (!history) return
    const start = f.kind === 'upgraded' ? today : membershipDates(1, today, currentEnd).start
    setF((x) => ({ ...x, start }))
  }, [f.kind, history, currentEnd, today])

  const gst = Number(settings.gst_percent)
  const calc = useMemo(() => {
    if (!pkg) return null
    const price = exGst(pkg.price, gst)
    const discount = exGst(Number(f.discount) || 0, gst)
    const credit = exGst(Number(f.past_credit) || 0, gst)
    const total = receivable(price, discount, credit, gst)
    const taxable = Math.max(price - discount - credit, 0)
    return { price, discount, credit, taxable, tax: round2(total - taxable), total, end: addDays(f.start, pkg.duration_days - 1) }
  }, [pkg, f.discount, f.past_credit, f.start, gst])

  const paid = f.paid === '' ? calc?.total ?? 0 : Number(f.paid)
  const balance = calc ? round2(calc.total - paid) : 0

  const save = async (e) => {
    e.preventDefault()
    if (!pkg) return toast('Choose a package', 'error')
    if (paid < 0 || paid > calc.total) return toast('Paid amount must be between 0 and the total.', 'error')
    if (Number(f.discount) + Number(f.past_credit) > Number(pkg.price)) return toast('Discount + credit cannot exceed the package price.', 'error')
    setBusy(true)
    let invoice
    try {
      invoice = await q(supabase.from('invoices').insert({
        member_id: member.id, category: 'membership', description: pkg.name, invoice_date: today,
        price: calc.price, discount: calc.discount, past_credit: calc.credit, gst_percent: gst,
        due_date: balance > 0 ? f.due_date : null, staff_id: f.staff_id || null,
      }).select().single())

      if (f.kind === 'upgraded' && currentEnd) {
        // Upgrade replaces the running plan.
        await q(supabase.from('memberships').update({ status: 'cancelled' }).eq('member_id', member.id).eq('status', 'active').gte('end_date', today))
      }
      await q(supabase.from('memberships').insert({
        member_id: member.id, package_id: pkg.id, kind: f.kind, start_date: f.start, end_date: calc.end,
        invoice_id: invoice.id, staff_id: f.staff_id || null,
      }))
      if (paid > 0) await q(supabase.from('payments').insert({ invoice_id: invoice.id, amount: paid, method: f.method, paid_on: today }))

      const fee = Number(f.reg_fee) || 0
      if (fee > 0) {
        const reg = await q(supabase.from('invoices').insert({
          member_id: member.id, category: 'registration', description: 'Registration fee', invoice_date: today,
          price: exGst(fee, gst), gst_percent: gst, staff_id: f.staff_id || null,
        }).select().single())
        await q(supabase.from('payments').insert({ invoice_id: reg.id, amount: reg.receivable, method: f.method, paid_on: today }))
      }
      if (member.status !== 'active') await q(supabase.from('members').update({ status: 'active' }).eq('id', member.id))

      toast(`Membership saved · Invoice #${invoice.invoice_no}`)
      onDone?.()
      onClose()
    } catch (err) {
      // Roll back the invoice if a later step failed (cascade removes its payments).
      if (invoice) await supabase.from('invoices').delete().eq('id', invoice.id)
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`Membership for ${member.full_name}`} onClose={onClose} wide
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" form="sell-form" disabled={busy || !history}>{busy && <Loader2 size={15} className="spin" />}Create invoice</button>
      </>}>
      <form id="sell-form" onSubmit={save} className="stack">
        {currentEnd && (
          <div className="alert blue">Current membership runs until <b>&nbsp;{fmtDate(currentEnd)}</b>. A renewal starts the next day.</div>
        )}
        <div className="grid2">
          <Field label="Package *" className="span2">
            <select className="select" required value={f.package_id} onChange={set('package_id')}>
              <option value="">Select package…</option>
              {active.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.duration_days} days · {inr(p.price)}{p.plan_type === 'pt' ? ' · PT' : ''}</option>)}
            </select>
          </Field>
          <Field label="Type">
            <div className="seg">
              {[['new', 'New'], ['renewed', 'Renewal'], ['upgraded', 'Upgrade']].map(([k, t]) => (
                <button type="button" key={k} className={f.kind === k ? 'on' : ''} onClick={() => setF({ ...f, kind: k })}>{t}</button>
              ))}
            </div>
          </Field>
          <Field label="Sold by">
            <select className="select" value={f.staff_id} onChange={set('staff_id')}>
              <option value="">— Front desk —</option>
              {staff.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.role})</option>)}
            </select>
          </Field>
          <Field label="Start date"><input className="input" type="date" required value={f.start} onChange={set('start')} /></Field>
          <Field label="End date"><input className="input" value={calc ? fmtDate(calc.end) : '—'} disabled /></Field>
          <Field label="Discount (₹)" hint="Off the GST-inclusive price"><input className="input" type="number" min="0" step="1" value={f.discount} onChange={set('discount')} /></Field>
          {f.kind === 'upgraded'
            ? <Field label="Past credit (₹)" hint="Unused value of the current plan"><input className="input" type="number" min="0" step="1" value={f.past_credit} onChange={set('past_credit')} /></Field>
            : <Field label="Registration fee (₹)" hint="Collected now, separate invoice"><input className="input" type="number" min="0" step="1" value={f.reg_fee} onChange={set('reg_fee')} /></Field>}
          <Field label="Amount paid now (₹)"><input className="input" type="number" min="0" step="1" placeholder={calc ? String(calc.total) : ''} value={f.paid} onChange={set('paid')} /></Field>
          <Field label="Payment method">
            <select className="select" value={f.method} onChange={set('method')}>{METHODS.map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}</select>
          </Field>
          {balance > 0 && <Field label="Balance due date"><input className="input" type="date" value={f.due_date} onChange={set('due_date')} /></Field>}
        </div>
        {calc && (
          <div className="summary-box">
            <div className="mline"><span>Price (ex-GST)</span><b className="num">{inr2(calc.price)}</b></div>
            {calc.discount > 0 && <div className="mline"><span>Discount</span><b className="num">− {inr2(calc.discount)}</b></div>}
            {calc.credit > 0 && <div className="mline"><span>Past credit</span><b className="num">− {inr2(calc.credit)}</b></div>}
            <div className="mline"><span>GST {gst}%</span><b className="num">{inr2(calc.tax)}</b></div>
            <div className="mline total"><span>Total receivable</span><b className="num">{inr(calc.total)}</b></div>
            <div className="mline"><span>Paid now</span><b className="num">{inr(paid)}</b></div>
            {balance > 0 && <div className="mline" style={{ color: 'var(--red)' }}><span>Balance due</span><b className="num" style={{ color: 'var(--red)' }}>{inr(balance)}</b></div>}
          </div>
        )}
      </form>
    </Modal>
  )
}
