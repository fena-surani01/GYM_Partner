import { useCallback, useEffect, useMemo, useState } from 'react'
import { TrendingUp, TrendingDown, Clock, Calendar, Trophy, Medal, Download } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Spinner, useUi } from '../components/ui'
import { buildPnl, PNL_SOURCES, inr, monthLabel, toCsv, downloadFile } from '../lib/calc'

export default function ProfitLoss() {
  const { staff } = useApp()
  const { fail } = useUi()
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  const [staffId, setStaffId] = useState('')
  const [data, setData] = useState(null)

  const load = useCallback(async () => {
    setData(null)
    try {
      const from = `${year}-01-01`, to = `${year}-12-31`
      let col = supabase.from('pnl_collection').select('paid_on, amount, source').gte('paid_on', from).lte('paid_on', to)
      let inv = supabase.from('pnl_remaining').select('invoice_date, remaining').gte('invoice_date', from).lte('invoice_date', to)
      if (staffId) { col = col.eq('staff_id', staffId); inv = inv.eq('staff_id', staffId) }
      // Expenses are gym-wide, so they are left out when one staff member is selected.
      const exp = staffId ? Promise.resolve([]) : q(supabase.from('pnl_expense').select('expense_date, amount').gte('expense_date', from).lte('expense_date', to))
      const [c, e, i] = await Promise.all([q(col), exp, q(inv)])
      setData(buildPnl(c, e, i))
    } catch (err) { fail(err) }
  }, [year, staffId, fail])

  useEffect(() => { load() }, [load])

  const lastMonth = year === thisYear ? new Date().getMonth() : 11
  const months = useMemo(() => data?.months.filter((m) => m.hasData || m.month <= lastMonth) ?? [], [data, lastMonth])
  const max = Math.max(1, ...months.map((m) => Math.max(m.collection, m.expense)))
  const sources = data ? [...PNL_SOURCES, ...Object.keys(data.grid).filter((s) => !PNL_SOURCES.includes(s))] : []

  const exportCsv = () => downloadFile(`profit-loss-${year}.csv`, toCsv(
    [...sources.map((s) => ({ s, v: data.grid[s] })), { s: 'Total collection', v: data.months.map((m) => m.collection) },
      { s: 'Expense', v: data.months.map((m) => m.expense) }, { s: 'Profit', v: data.months.map((m) => m.profit) }],
    [{ label: 'Source', value: (r) => r.s }, ...Array.from({ length: 12 }, (_, i) => ({ label: `${monthLabel(i)} ${year}`, value: (r) => r.v[i] }))],
  ))

  return (
    <>
      <div className="page-head">
        <div><div className="crumb">All Reports</div><h1>Profit & Loss</h1><p>Money collected vs spent, month by month</p></div>
        <div className="row wrap">
          <select className="select" style={{ width: 200 }} value={staffId} onChange={(e) => setStaffId(e.target.value)}>
            <option value="">All staff / trainers</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
          </select>
          <select className="select" style={{ width: 110 }} value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {[0, 1, 2, 3].map((d) => <option key={d}>{thisYear - d}</option>)}
          </select>
          <button className="btn" onClick={exportCsv} disabled={!data}><Download size={16} />Export</button>
        </div>
      </div>

      {!data ? <Spinner /> : (
        <div className="stack">
          <div className="stats" style={{ marginBottom: 0 }}>
            <Stat icon={TrendingUp} tone="blue" label="Total collection" value={inr(data.totals.collection)} />
            <Stat icon={TrendingDown} tone="red" label="Total expense" value={inr(data.totals.expense)} sub={staffId ? 'Not split by staff' : undefined} />
            <Stat icon={Clock} tone="amber" label="Total remaining" value={inr(data.totals.remaining)} sub="Unpaid invoice balances" />
            <Stat icon={data.totals.profit >= 0 ? Trophy : TrendingDown} tone={data.totals.profit >= 0 ? 'green' : 'red'} label="Profit / Loss"
              value={`${data.totals.profit >= 0 ? '+' : '−'}${inr(Math.abs(data.totals.profit))}`} />
          </div>

          <div className="card">
            <div className="card-head">
              <h3>Collection vs expense · {year}</h3>
              <div className="legend"><span><i style={{ background: 'var(--primary)' }} />Collection</span><span><i style={{ background: '#cbd5e1' }} />Expense</span></div>
            </div>
            <div className="card-body">
              <div className="bars">
                {months.map((m) => (
                  <div className="bar-col" key={m.month} title={`${monthLabel(m.month)}: ${inr(m.collection)} in, ${inr(m.expense)} out`}>
                    <div className="bar-pair">
                      <div className="bar" style={{ height: `${(m.collection / max) * 100}%` }} />
                      <div className="bar exp" style={{ height: `${(m.expense / max) * 100}%` }} />
                    </div>
                    <small>{monthLabel(m.month)}</small>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-head"><h3>Monthly breakdown</h3><span className="muted" style={{ fontSize: 13 }}>Ranked by profit</span></div>
            <div className="card-body pnl-months">
              {months.map((m) => <MonthCard key={m.month} m={m} year={year} />)}
            </div>
          </div>

          <div className="card">
            <div className="card-head"><h3>Collection breakdown by source</h3></div>
            <div className="table-wrap">
              <table className="tbl">
                <thead><tr><th>Source</th>{months.map((m) => <th key={m.month} className="right">{monthLabel(m.month)}</th>)}<th className="right">Total</th></tr></thead>
                <tbody>
                  {sources.map((s) => {
                    const total = months.reduce((t, m) => t + data.grid[s][m.month], 0)
                    return (
                      <tr key={s}>
                        <td><b style={{ fontWeight: 600 }}>{s}</b></td>
                        {months.map((m) => <td key={m.month} className={`right num ${data.grid[s][m.month] ? '' : 'faint'}`}>{inr(data.grid[s][m.month])}</td>)}
                        <td className="right num"><b>{inr(total)}</b></td>
                      </tr>
                    )
                  })}
                  <tr style={{ background: 'var(--surface-2)' }}>
                    <td><b>Total collection</b></td>
                    {months.map((m) => <td key={m.month} className="right num"><b>{inr(m.collection)}</b></td>)}
                    <td className="right num"><b>{inr(data.totals.collection)}</b></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function Stat({ icon: Icon, tone, label, value, sub }) {
  return (
    <div className="card stat">
      <div className={`stat-ic bg-${tone}`}><Icon size={20} /></div>
      <div><div className="lbl">{label}</div><div className="val">{value}</div>{sub && <div className="sub">{sub}</div>}</div>
    </div>
  )
}

function MonthCard({ m, year }) {
  const loss = m.profit < 0
  const RankIcon = m.rank === 1 ? Trophy : m.rank <= 3 ? Medal : null
  return (
    <div className={`mcard ${loss ? 'loss' : ''} ${m.hasData ? '' : 'empty-m'}`}>
      <div className="m-top">
        <span className="row" style={{ gap: 6 }}><Calendar size={14} />{monthLabel(m.month)} {year}</span>
        {m.rank && <span className={`rank ${m.rank <= 3 ? `r${m.rank}` : ''}`}>{RankIcon && <RankIcon size={12} />}#{m.rank}</span>}
      </div>
      <div className="m-profit num">{loss ? '−' : '+'}{inr(Math.abs(m.profit))}</div>
      <div className="mline"><span className="row" style={{ gap: 6 }}><TrendingUp size={13} color="var(--green)" />Collection</span><b className="num">{inr(m.collection)}</b></div>
      <div className="mline"><span className="row" style={{ gap: 6 }}><TrendingDown size={13} color="var(--red)" />Expense</span><b className="num">{inr(m.expense)}</b></div>
      <div className="mline"><span className="row" style={{ gap: 6 }}><Clock size={13} color="var(--amber)" />Remaining</span><b className="num" style={{ color: m.remaining ? 'var(--amber)' : undefined }}>{inr(m.remaining)}</b></div>
    </div>
  )
}
