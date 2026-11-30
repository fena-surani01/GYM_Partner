import { useState } from 'react'
import { supabase, q } from '../lib/supabase'
import { Modal, Field, useUi } from './ui'
import { inr, isoDate, round2 } from '../lib/calc'

// Collect payment against an invoice (row from invoice_summary).
export default function PaymentModal({ invoice, onClose, onDone }) {
  const { toast, fail } = useUi()
  const [f, setF] = useState({ amount: invoice.remaining, method: 'cash', paid_on: isoDate(), note: '' })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const save = async (e) => {
    e.preventDefault()
    const amount = round2(Number(f.amount))
    if (!(amount > 0) || amount > Number(invoice.remaining)) return toast(`Amount must be between 1 and ${inr(invoice.remaining)}.`, 'error')
    setBusy(true)
    try {
      await q(supabase.from('payments').insert({ invoice_id: invoice.id, amount, method: f.method, paid_on: f.paid_on, note: f.note || null }))
      toast(`${inr(amount)} received`)
      onDone?.()
      onClose()
    } catch (err) { fail(err) } finally { setBusy(false) }
  }

  return (
    <Modal title={`Collect payment · Invoice #${invoice.invoice_no}`} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" form="pay-form" disabled={busy}>Save payment</button>
      </>}>
      <form id="pay-form" onSubmit={save} className="stack">
        <div className="summary-box">
          <div className="mline"><span>{invoice.full_name}</span><b>{invoice.description}</b></div>
          <div className="mline"><span>Receivable</span><b className="num">{inr(invoice.receivable)}</b></div>
          <div className="mline"><span>Received so far</span><b className="num">{inr(invoice.received)}</b></div>
          <div className="mline total"><span>Remaining</span><b className="num" style={{ color: 'var(--red)' }}>{inr(invoice.remaining)}</b></div>
        </div>
        <div className="grid2">
          <Field label="Amount (₹)"><input className="input" type="number" min="1" step="0.01" required value={f.amount} onChange={set('amount')} autoFocus /></Field>
          <Field label="Method">
            <select className="select" value={f.method} onChange={set('method')}>
              {['cash', 'upi', 'card', 'bank'].map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}
            </select>
          </Field>
          <Field label="Date"><input className="input" type="date" required value={f.paid_on} onChange={set('paid_on')} /></Field>
          <Field label="Note"><input className="input" value={f.note} onChange={set('note')} placeholder="Optional" /></Field>
        </div>
      </form>
    </Modal>
  )
}
