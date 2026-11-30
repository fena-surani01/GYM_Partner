import { useState } from 'react'
import { supabase, q } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Modal, Field, useUi } from './ui'
import MemberPicker from './MemberPicker'
import { inr, inr2, exGst, receivable, isoDate, round2 } from '../lib/calc'

// Sell store items (supplements, merchandise) to a member. Creates a 'store' invoice + payment.
export default function StoreSale({ onClose, onDone }) {
  const { settings, staff } = useApp()
  const { toast, fail } = useUi()
  const gst = Number(settings.gst_percent)
  const [member, setMember] = useState(null)
  const [f, setF] = useState({ item: '', qty: 1, unit: '', discount: 0, paid: '', method: 'cash', staff_id: '' })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const gross = (Number(f.qty) || 0) * (Number(f.unit) || 0)
  const price = exGst(gross, gst)
  const discount = exGst(Number(f.discount) || 0, gst)
  const total = receivable(price, discount, 0, gst)
  const paid = f.paid === '' ? total : Number(f.paid)

  const save = async (e) => {
    e.preventDefault()
    if (!member) return toast('Select a member', 'error')
    if (!(gross > 0)) return toast('Enter quantity and price', 'error')
    if (Number(f.discount) > gross) return toast('Discount cannot exceed the amount', 'error')
    if (paid < 0 || paid > total) return toast('Paid amount must be between 0 and the total', 'error')
    setBusy(true)
    let inv
    try {
      inv = await q(supabase.from('invoices').insert({
        member_id: member.id, category: 'store', description: `${f.item.trim()} × ${f.qty}`, invoice_date: isoDate(),
        price, discount, gst_percent: gst, staff_id: f.staff_id || null, due_date: paid < total ? isoDate() : null,
      }).select().single())
      if (paid > 0) await q(supabase.from('payments').insert({ invoice_id: inv.id, amount: paid, method: f.method }))
      toast(`Store invoice #${inv.invoice_no} created`)
      onDone?.()
      onClose()
    } catch (err) {
      if (inv) await supabase.from('invoices').delete().eq('id', inv.id)
      fail(err)
    } finally { setBusy(false) }
  }

  return (
    <Modal title="New store sale" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" form="store-form" disabled={busy}>Create invoice</button></>}>
      <form id="store-form" className="stack" onSubmit={save}>
        <Field label="Member *"><MemberPicker value={member} onChange={setMember} /></Field>
        <div className="grid2">
          <Field label="Item *" className="span2"><input className="input" required value={f.item} onChange={set('item')} placeholder="e.g. Whey protein 1kg" /></Field>
          <Field label="Quantity"><input className="input" type="number" min="1" step="1" required value={f.qty} onChange={set('qty')} /></Field>
          <Field label="Unit price (₹, incl. GST)"><input className="input" type="number" min="0" step="1" required value={f.unit} onChange={set('unit')} /></Field>
          <Field label="Discount (₹)"><input className="input" type="number" min="0" step="1" value={f.discount} onChange={set('discount')} /></Field>
          <Field label="Sold by">
            <select className="select" value={f.staff_id} onChange={set('staff_id')}>
              <option value="">— Front desk —</option>
              {staff.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
          </Field>
          <Field label="Paid now (₹)"><input className="input" type="number" min="0" step="1" placeholder={String(total)} value={f.paid} onChange={set('paid')} /></Field>
          <Field label="Method">
            <select className="select" value={f.method} onChange={set('method')}>{['cash', 'upi', 'card', 'bank'].map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}</select>
          </Field>
        </div>
        <div className="summary-box">
          <div className="mline"><span>Price (ex-GST)</span><b className="num">{inr2(price)}</b></div>
          {discount > 0 && <div className="mline"><span>Discount</span><b className="num">− {inr2(discount)}</b></div>}
          <div className="mline"><span>GST {gst}%</span><b className="num">{inr2(round2(total - Math.max(price - discount, 0)))}</b></div>
          <div className="mline total"><span>Total</span><b className="num">{inr(total)}</b></div>
        </div>
      </form>
    </Modal>
  )
}
