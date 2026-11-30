import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Printer } from 'lucide-react'
import Logo from '../components/Logo'
import { supabase, q } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Spinner } from '../components/ui'
import { InvoiceStatus } from '../components/badges'
import { inr2, fmtDate, round2 } from '../lib/calc'

// Printable GST invoice. Browser "Save as PDF" gives the PDF.
export default function InvoicePrint() {
  const { id } = useParams()
  const { settings } = useApp()
  const [inv, setInv] = useState(null)
  const [pays, setPays] = useState([])
  const [err, setErr] = useState('')

  useEffect(() => {
    Promise.all([
      q(supabase.from('invoice_summary').select('*').eq('id', id).single()),
      q(supabase.from('payments').select('*').eq('invoice_id', id).order('paid_on')),
    ]).then(([i, p]) => { setInv(i); setPays(p) }).catch((e) => setErr(e.message))
  }, [id])

  if (err) return <div className="empty">{err}</div>
  if (!inv) return <Spinner />
  const taxable = round2(Math.max(inv.price - inv.discount - inv.past_credit, 0))
  const tax = round2(inv.receivable - taxable)

  return (
    <div style={{ maxWidth: 820, margin: '24px auto', padding: '0 16px' }}>
      <div className="row no-print" style={{ justifyContent: 'flex-end', marginBottom: 12 }}>
        <button className="btn primary" onClick={() => window.print()}><Printer size={16} />Print / Save PDF</button>
      </div>
      <div className="card" style={{ padding: 36 }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <Logo name={settings.gym_name} />
            <div className="kicker" style={{ marginTop: 10 }}>Tax invoice</div>
          </div>
          <div className="right">
            <h2 style={{ fontSize: 22 }}>#{inv.invoice_no}</h2>
            <div className="muted">{fmtDate(inv.invoice_date)}</div>
            <div style={{ marginTop: 6 }}><InvoiceStatus status={inv.status} /></div>
          </div>
        </div>
        <hr style={{ border: 0, borderTop: '1px solid var(--line)', margin: '24px 0' }} />
        <div className="muted" style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em' }}>Billed to</div>
        <div style={{ marginTop: 6 }}><b style={{ fontSize: 15 }}>{inv.full_name}</b><div className="muted">Member #{inv.member_no} · {inv.phone}</div></div>
        <table className="tbl" style={{ marginTop: 24 }}>
          <thead><tr><th>Description</th><th className="right">Price</th><th className="right">Discount</th><th className="right">Past credit</th><th className="right">Taxable</th></tr></thead>
          <tbody><tr>
            <td><b>{inv.description}</b><div className="muted" style={{ fontSize: 12, textTransform: 'capitalize' }}>{inv.category}</div></td>
            <td className="right num">{inr2(inv.price)}</td><td className="right num">{inr2(inv.discount)}</td>
            <td className="right num">{inr2(inv.past_credit)}</td><td className="right num">{inr2(taxable)}</td>
          </tr></tbody>
        </table>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
          <div className="summary-box" style={{ width: 320 }}>
            <div className="mline"><span>Taxable value</span><b className="num">{inr2(taxable)}</b></div>
            <div className="mline"><span>CGST {inv.gst_percent / 2}%</span><b className="num">{inr2(tax / 2)}</b></div>
            <div className="mline"><span>SGST {inv.gst_percent / 2}%</span><b className="num">{inr2(tax / 2)}</b></div>
            <div className="mline total"><span>Total</span><b className="num">₹{inr2(inv.receivable)}</b></div>
            <div className="mline"><span>Received</span><b className="num">₹{inr2(inv.received)}</b></div>
            <div className="mline"><span>Balance</span><b className="num" style={{ color: inv.remaining > 0 ? 'var(--red)' : undefined }}>₹{inr2(inv.remaining)}</b></div>
          </div>
        </div>
        {pays.length > 0 && (
          <>
            <h4 style={{ margin: '24px 0 8px' }}>Payments</h4>
            <table className="tbl">
              <thead><tr><th>Date</th><th>Method</th><th>Note</th><th className="right">Amount</th></tr></thead>
              <tbody>{pays.map((p) => <tr key={p.id}><td>{fmtDate(p.paid_on)}</td><td>{p.method.toUpperCase()}</td><td className="muted">{p.note || '—'}</td><td className="right num">₹{inr2(p.amount)}</td></tr>)}</tbody>
            </table>
          </>
        )}
        {inv.due_date && inv.remaining > 0 && <p className="muted" style={{ marginTop: 16 }}>Balance due by <b>{fmtDate(inv.due_date)}</b>.</p>}
        <p className="faint" style={{ marginTop: 32, fontSize: 12, textAlign: 'center' }}>Thank you for training with {settings.gym_name}. This is a computer-generated invoice.</p>
      </div>
    </div>
  )
}
