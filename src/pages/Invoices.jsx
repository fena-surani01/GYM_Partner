import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Search, Check, Ban, IndianRupee, Printer, MessageCircle, ShoppingBag } from 'lucide-react'
import { supabase, q, qc, fetchAll } from '../lib/supabase'
import { useApp } from '../lib/app'
import { PageSize, Pager, EmptyRow, useDebounced, useUi } from '../components/ui'
import { CategoryBadge } from '../components/badges'
import PaymentModal from '../components/PaymentModal'
import StoreSale from '../components/StoreSale'
import { inr, inr2, fmtDate, toCsv, downloadFile, isoDate } from '../lib/calc'

const STATUSES = [['pending', 'Pending Approval'], ['approved', 'Approved'], ['discontinued', 'Discontinued']]
const TYPES = [['', 'All types'], ['membership', 'Membership'], ['store', 'Store'], ['registration', 'Registration']]

export default function Invoices() {
  const [params, setParams] = useSearchParams()
  const { settings } = useApp()
  const { toast, fail, confirm } = useUi()
  const [status, setStatus] = useState('approved')
  const [type, setType] = useState(params.get('type') || '')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [counts, setCounts] = useState({})
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState(new Set())
  const [paying, setPaying] = useState(null)
  const [selling, setSelling] = useState(false)
  const term = useDebounced(search.trim())

  // Sidebar links set ?type=store and ?sale=1.
  useEffect(() => {
    setType(params.get('type') || '')
    if (params.get('sale')) {
      setSelling(true)
      const p = new URLSearchParams(params); p.delete('sale'); setParams(p, { replace: true })
    }
  }, [params, setParams])

  const build = useCallback((query) => {
    if (type) query = query.eq('category', type)
    if (from) query = query.gte('invoice_date', from)
    if (to) query = query.lte('invoice_date', to)
    if (term) {
      const safe = term.replace(/[,()%]/g, '')
      const ors = [`full_name.ilike.%${safe}%`, `phone.ilike.%${safe}%`, `description.ilike.%${safe}%`]
      if (/^\d+$/.test(safe)) ors.push(`invoice_no.eq.${safe}`)
      query = query.or(ors.join(','))
    }
    return query
  }, [type, from, to, term])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const start = (page - 1) * pageSize
      const [list, ...cs] = await Promise.all([
        qc(build(supabase.from('invoice_summary').select('*', { count: 'exact' })).eq('status', status)
          .order('invoice_no', { ascending: false }).range(start, start + pageSize - 1)),
        ...STATUSES.map(([s]) => qc(build(supabase.from('invoice_summary').select('id', { count: 'exact', head: true })).eq('status', s))),
      ])
      setRows(list.data)
      setTotal(list.count)
      setCounts(Object.fromEntries(STATUSES.map(([s], i) => [s, cs[i].count])))
    } catch (e) { fail(e) } finally { setLoading(false) }
  }, [build, status, page, pageSize, fail])

  useEffect(() => { load() }, [load])
  useEffect(() => { setPage(1); setSelected(new Set()) }, [status, type, from, to, term, pageSize])

  const setStatusOf = async (ids, next) => {
    const label = next === 'approved' ? 'Approve' : 'Discontinue'
    const ok = await confirm({
      title: `${label} ${ids.length > 1 ? `${ids.length} invoices` : 'invoice'}?`, danger: next === 'discontinued', okText: label,
      message: next === 'discontinued'
        ? 'The sale is cancelled: its membership is cancelled and its payments no longer count in reports.'
        : 'Approved invoices are final and appear in the Approved list.',
    })
    if (!ok) return
    try {
      await q(supabase.from('invoices').update({ status: next }).in('id', ids))
      if (next === 'discontinued') await q(supabase.from('memberships').update({ status: 'cancelled' }).in('invoice_id', ids))
      toast(`${ids.length} invoice${ids.length > 1 ? 's' : ''} ${next}`)
      setSelected(new Set())
      load()
    } catch (e) { fail(e) }
  }

  const exportCsv = async () => {
    try {
      const data = await fetchAll(() => build(supabase.from('invoice_summary').select('*')).eq('status', status).order('invoice_no', { ascending: false }))
      downloadFile(`invoices-${status}-${isoDate()}.csv`, toCsv(data, [
        { label: 'Invoice No', value: (r) => r.invoice_no }, { label: 'Date', value: (r) => r.invoice_date },
        { label: 'Name', value: (r) => r.full_name }, { label: 'Contact', value: (r) => r.phone },
        { label: 'Category', value: (r) => r.category }, { label: 'Description', value: (r) => r.description },
        { label: 'Price', value: (r) => r.price }, { label: 'Discount', value: (r) => r.discount },
        { label: 'Past Credit', value: (r) => r.past_credit }, { label: 'GST %', value: (r) => r.gst_percent },
        { label: 'Receivable', value: (r) => r.receivable }, { label: 'Received', value: (r) => r.received },
        { label: 'Remaining', value: (r) => r.remaining }, { label: 'Status', value: (r) => r.status },
      ]))
      toast(`Exported ${data.length} invoices`)
    } catch (e) { fail(e) }
  }

  const whatsapp = (i) => {
    const phone = i.phone.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')
    const text = `Hi ${i.full_name}, your invoice #${i.invoice_no} from ${settings.gym_name}\n${i.description}\nTotal: ${inr(i.receivable)}\nPaid: ${inr(i.received)}\nBalance: ${inr(i.remaining)}\n${window.location.origin}/portal/invoices/${i.id}/print`
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
  }

  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const allOn = rows.length > 0 && rows.every((r) => selected.has(r.id))

  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumb">Finance</div>
          <h1>{type === 'store' ? 'Store Invoices' : 'Manage Invoices'}</h1>
          <p>GST invoices for memberships, store sales and registration fees</p>
        </div>
        <div className="row wrap">
          <select className="select" style={{ width: 170 }} value={type} onChange={(e) => setParams(e.target.value ? { type: e.target.value } : {})}>
            {TYPES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
          <button className="btn" onClick={exportCsv}><Download size={16} />Export</button>
          <button className="btn primary" onClick={() => setSelling(true)}><ShoppingBag size={16} />New store sale</button>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="tabs">
            {STATUSES.map(([k, t]) => (
              <button key={k} className={`tab ${status === k ? 'on' : ''}`} onClick={() => setStatus(k)}>{t}<span className="cnt">{counts[k] ?? '…'}</span></button>
            ))}
          </div>
          <div className="row">
            <span className="muted" style={{ fontSize: 13 }}>From</span>
            <input type="date" className="input sm" style={{ width: 150 }} value={from} onChange={(e) => setFrom(e.target.value)} />
            <span className="muted" style={{ fontSize: 13 }}>To</span>
            <input type="date" className="input sm" style={{ width: 150 }} value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
        <div className="table-tools">
          <div className="searchbox grow" style={{ maxWidth: 340 }}>
            <Search size={16} />
            <input className="input sm" placeholder="Search name, phone, invoice no or item" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {selected.size > 0 && status === 'pending' && (
            <button className="btn sm dark" onClick={() => setStatusOf([...selected], 'approved')}><Check size={14} />Approve {selected.size} selected</button>
          )}
          <div className="grow" />
          <PageSize value={pageSize} onChange={setPageSize} />
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                {status === 'pending' && <th className="chk"><input type="checkbox" checked={allOn} onChange={() => setSelected(allOn ? new Set() : new Set(rows.map((r) => r.id)))} aria-label="Select all" /></th>}
                <th>Invoice</th><th>Member</th><th>Category</th><th>Description</th>
                <th className="right">Price</th><th className="right">Discount</th><th className="right">Past credit</th>
                <th className="right">Receivable</th><th className="right">Received</th><th className="right">Remaining</th><th className="right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? <EmptyRow cols={12} loading={loading} text="No invoices in this view" /> : rows.map((i) => (
                <tr key={i.id}>
                  {status === 'pending' && <td><input type="checkbox" checked={selected.has(i.id)} onChange={() => toggle(i.id)} /></td>}
                  <td><b className="num">#{i.invoice_no}</b><div className="muted" style={{ fontSize: 12 }}>{fmtDate(i.invoice_date)}</div></td>
                  <td><b style={{ fontWeight: 600 }}>{i.full_name}</b><div className="muted num" style={{ fontSize: 12 }}>{i.phone}</div></td>
                  <td><CategoryBadge category={i.category} /></td>
                  <td>{i.description}</td>
                  <td className="right num">{inr2(i.price)}</td>
                  <td className="right num">{inr2(i.discount)}</td>
                  <td className="right num">{inr2(i.past_credit)}</td>
                  <td className="right num"><b>{inr2(i.receivable)}</b></td>
                  <td className="right num">{inr2(i.received)}</td>
                  <td className="right num" style={{ color: Number(i.remaining) > 0 ? 'var(--red)' : undefined, fontWeight: 600 }}>{inr2(i.remaining)}</td>
                  <td className="right" style={{ whiteSpace: 'nowrap' }}>
                    {i.status === 'pending' && <button className="act green" title="Approve" onClick={() => setStatusOf([i.id], 'approved')}><Check size={15} /></button>}
                    {Number(i.remaining) > 0 && i.status !== 'discontinued' && <button className="act green" title="Collect payment" onClick={() => setPaying(i)}><IndianRupee size={15} /></button>}
                    {/* WhatsApp hidden for now; will be enabled later. */}
                    {/* <button className="act" title="Send on WhatsApp" onClick={() => whatsapp(i)}><MessageCircle size={15} /></button> */}
                    <a className="act" title="Print / PDF" href={`/admin/invoices/${i.id}/print`} target="_blank" rel="noreferrer"><Printer size={15} /></a>
                    {i.status !== 'discontinued' && <button className="act red" title="Discontinue" onClick={() => setStatusOf([i.id], 'discontinued')}><Ban size={15} /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={page} pageSize={pageSize} total={total} onPage={setPage} />
      </div>

      {paying && <PaymentModal invoice={paying} onClose={() => setPaying(null)} onDone={load} />}
      {selling && <StoreSale onClose={() => setSelling(false)} onDone={() => (status === 'pending' ? load() : setStatus('pending'))} />}
    </>
  )
}
