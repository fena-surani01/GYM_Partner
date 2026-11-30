import { Printer } from 'lucide-react'
import { supabase, q } from '../../lib/supabase'
import { Spinner, EmptyRow } from '../../components/ui'
import { InvoiceStatus, CategoryBadge } from '../../components/badges'
import { usePortal } from './usePortal'
import Unlinked from './Unlinked'
import { fmtDate, inr } from '../../lib/calc'

export default function MyInvoices() {
  const d = usePortal((id) => q(supabase.from('invoice_summary').select('*').eq('member_id', id).neq('status', 'discontinued').order('invoice_no', { ascending: false })))
  if (!d) return <Spinner />
  if (d.unlinked) return <Unlinked />
  const due = d.reduce((s, i) => s + Number(i.remaining), 0)
  return (
    <>
      <div className="page-head">
        <div><span className="kicker">Invoices</span><h1>My invoices</h1></div>
        {due > 0 && <span className="badge red" style={{ fontSize: 14, padding: '8px 14px' }}>Balance due {inr(due)}</span>}
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Invoice</th><th>Date</th><th>For</th><th className="right">Total</th><th className="right">Paid</th><th className="right">Balance</th><th>Status</th><th /></tr></thead>
            <tbody>
              {d.length === 0 ? <EmptyRow cols={8} text="No invoices yet" /> : d.map((i) => (
                <tr key={i.id}>
                  <td className="num"><b>#{i.invoice_no}</b></td><td>{fmtDate(i.invoice_date)}</td>
                  <td><CategoryBadge category={i.category} /> {i.description}</td>
                  <td className="right num">{inr(i.receivable)}</td><td className="right num">{inr(i.received)}</td>
                  <td className="right num" style={{ color: Number(i.remaining) > 0 ? 'var(--red)' : undefined, fontWeight: 600 }}>{inr(i.remaining)}</td>
                  <td><InvoiceStatus status={i.status} /></td>
                  <td className="right"><a className="act" title="Print / PDF" href={`/portal/invoices/${i.id}/print`} target="_blank" rel="noreferrer"><Printer size={15} /></a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
