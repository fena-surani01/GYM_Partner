import { useCallback, useEffect, useState } from 'react'
import { Plus, Trash2, Download } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { Modal, Field, EmptyRow, useUi } from '../components/ui'
import { inr, inr2, fmtDate, isoDate, toCsv, downloadFile } from '../lib/calc'

const CATEGORIES = ['Rent', 'Salary', 'Electricity', 'Equipment', 'Maintenance', 'Marketing', 'Store stock', 'Other']

export default function Expenses() {
  const { toast, fail, confirm } = useUi()
  const [month, setMonth] = useState(isoDate().slice(0, 7))
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [y, m] = month.split('-').map(Number)
      const end = isoDate(new Date(y, m, 0))
      setRows(await q(supabase.from('expenses').select('*').gte('expense_date', `${month}-01`).lte('expense_date', end).order('expense_date', { ascending: false })))
    } catch (e) { fail(e) } finally { setLoading(false) }
  }, [month, fail])
  useEffect(() => { load() }, [load])

  const total = rows.reduce((s, r) => s + Number(r.amount), 0)
  const byCat = Object.entries(rows.reduce((a, r) => ({ ...a, [r.category]: (a[r.category] || 0) + Number(r.amount) }), {})).sort((a, b) => b[1] - a[1])

  const remove = async (r) => {
    if (!(await confirm({ title: 'Delete expense?', message: `${r.category} · ${inr(r.amount)} on ${fmtDate(r.expense_date)}`, danger: true, okText: 'Delete' }))) return
    try { await q(supabase.from('expenses').delete().eq('id', r.id)); toast('Expense deleted'); load() } catch (e) { fail(e) }
  }

  return (
    <>
      <div className="page-head">
        <div><div className="crumb">Finance</div><h1>Expenses</h1><p>Costs here are subtracted in the Profit & Loss report.</p></div>
        <div className="row">
          <input type="month" className="input" style={{ width: 170 }} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          <button className="btn" onClick={() => downloadFile(`expenses-${month}.csv`, toCsv(rows, [
            { label: 'Date', value: (r) => r.expense_date }, { label: 'Category', value: (r) => r.category },
            { label: 'Amount', value: (r) => r.amount }, { label: 'Note', value: (r) => r.note }]))}><Download size={16} />Export</button>
          <button className="btn primary" onClick={() => setAdding(true)}><Plus size={16} />Add expense</button>
        </div>
      </div>
      <div className="dash-grid">
        <div className="card">
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>Date</th><th>Category</th><th>Note</th><th className="right">Amount</th><th /></tr></thead>
              <tbody>
                {rows.length === 0 ? <EmptyRow cols={5} loading={loading} text="No expenses this month" /> : rows.map((r) => (
                  <tr key={r.id}>
                    <td>{fmtDate(r.expense_date)}</td><td><span className="chip">{r.category}</span></td>
                    <td className="muted">{r.note || '—'}</td><td className="right num"><b>₹{inr2(r.amount)}</b></td>
                    <td className="right"><button className="act red" onClick={() => remove(r)}><Trash2 size={15} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <div className="card-head"><h3>This month</h3><b style={{ fontSize: 18, color: 'var(--red)' }}>{inr(total)}</b></div>
          {byCat.length === 0 ? <div className="empty">Nothing yet</div> : byCat.map(([c, v]) => (
            <div key={c} className="list-row">
              <span className="grow">{c}</span>
              <div style={{ width: 110, height: 6, background: 'var(--surface-2)', borderRadius: 3 }}><div style={{ width: `${(v / total) * 100}%`, height: 6, background: 'var(--red)', borderRadius: 3 }} /></div>
              <b className="num" style={{ width: 90, textAlign: 'right' }}>{inr(v)}</b>
            </div>
          ))}
        </div>
      </div>
      {adding && <ExpenseForm onClose={() => setAdding(false)} onSaved={load} />}
    </>
  )
}

function ExpenseForm({ onClose, onSaved }) {
  const { toast, fail } = useUi()
  const [f, setF] = useState({ expense_date: isoDate(), category: 'Rent', amount: '', note: '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = async (e) => {
    e.preventDefault()
    try {
      await q(supabase.from('expenses').insert({ ...f, amount: Number(f.amount), note: f.note.trim() || null }))
      toast('Expense added'); onSaved(); onClose()
    } catch (err) { fail(err) }
  }
  return (
    <Modal title="Add expense" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" form="exp-form">Save</button></>}>
      <form id="exp-form" className="grid2" onSubmit={save}>
        <Field label="Date"><input className="input" type="date" required value={f.expense_date} onChange={set('expense_date')} /></Field>
        <Field label="Amount (₹) *"><input className="input" type="number" min="1" step="0.01" required autoFocus value={f.amount} onChange={set('amount')} /></Field>
        <Field label="Category" className="span2">
          <input className="input" list="exp-cats" required value={f.category} onChange={set('category')} />
          <datalist id="exp-cats">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field label="Note" className="span2"><input className="input" value={f.note} onChange={set('note')} /></Field>
      </form>
    </Modal>
  )
}
