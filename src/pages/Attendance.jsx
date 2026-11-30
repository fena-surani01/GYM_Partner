import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Fingerprint, Search, ExternalLink, Trash2, Phone, Clock, Radio, CheckCircle2, LogOut } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Avatar, PageSize, Pager, EmptyRow, useUi } from '../components/ui'
import { ExpiryBadge } from '../components/badges'
import { checkIn, checkOut, findMember, notifyAttendance } from '../lib/checkin'
import { isoDate, nowTime, fmtDate, fmtTime, inr, expiryState, stayLength } from '../lib/calc'

const TABS = [['all', 'All Punches'], ['inside', 'Inside now'], ['expiring', 'Expiring Soon'], ['expired', 'Expired'], ['dues', 'Pending Dues']]

export default function Attendance() {
  const { settings } = useApp()
  const ui = useUi()
  const [date, setDate] = useState(isoDate())
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const [lookup, setLookup] = useState('')
  const [busy, setBusy] = useState(false)
  const [auto, setAuto] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const load = useCallback(async (quiet) => {
    if (!quiet) setLoading(true)
    try {
      const punches = await q(supabase.from('attendance').select('*').eq('punch_date', date).order('punch_time', { ascending: false }))
      const ids = [...new Set(punches.map((p) => p.member_id))]
      const members = ids.length ? await q(supabase.from('member_status').select('*').in('id', ids)) : []
      const byId = Object.fromEntries(members.map((m) => [m.id, m]))
      setRows(punches.filter((p) => byId[p.member_id]).map((p) => ({ ...p, m: byId[p.member_id] })))
    } catch (e) { ui.fail(e) } finally { setLoading(false) }
  }, [date, ui])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (!auto) return
    const t = setInterval(() => load(true), 5000)
    return () => clearInterval(t)
  }, [auto, load])
  useEffect(() => setPage(1), [tab, search, date, pageSize])

  // Tab membership is judged on the selected date.
  const classify = useCallback((r) => {
    const s = expiryState(r.m.end_date, date, settings.expiring_days).state
    return { inside: !r.punch_out, expiring: s === 'expiring', expired: s === 'expired' || s === 'none', dues: Number(r.m.due) > 0 }
  }, [date, settings.expiring_days])

  const counts = useMemo(() => {
    const c = { all: rows.length, inside: 0, expiring: 0, expired: 0, dues: 0 }
    rows.forEach((r) => { const k = classify(r); for (const t of ['inside', 'expiring', 'expired', 'dues']) if (k[t]) c[t]++ })
    return c
  }, [rows, classify])

  const filtered = useMemo(() => {
    const t = search.trim().toLowerCase()
    return rows.filter((r) => (tab === 'all' || classify(r)[tab]) &&
      (!t || r.m.full_name.toLowerCase().includes(t) || r.m.phone.includes(t) || String(r.m.member_no) === t))
  }, [rows, tab, search, classify])
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize)

  const mark = async (e) => {
    e.preventDefault()
    if (!lookup.trim()) return
    setBusy(true)
    try {
      const m = await findMember(lookup)
      if (!m) ui.toast(`No member found for “${lookup}”`, 'error')
      else if (await checkIn(m, { ...ui, expiringDays: settings.expiring_days })) {
        setLookup('')
        if (date !== isoDate()) setDate(isoDate())
        else load(true)
      }
    } catch (err) { ui.fail(err) } finally { setBusy(false) }
  }

  const markOut = async (r) => {
    try { if (await checkOut(r, r.m.full_name, ui.toast)) load(true) } catch (e) { ui.fail(e) }
  }

  const removePunch = async (r) => {
    if (!(await ui.confirm({ title: 'Remove punch?', message: `Remove ${r.m.full_name}'s attendance for ${fmtDate(r.punch_date)}?`, danger: true, okText: 'Remove' }))) return
    try { await q(supabase.from('attendance').delete().eq('id', r.id)); ui.toast('Punch removed'); notifyAttendance(); load(true) } catch (e) { ui.fail(e) }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumb row" style={{ gap: 6 }}><Radio size={13} color="var(--green)" /> Live</div>
          <h1>Live Attendance</h1>
          <p>{fmtDate(date)} · {rows.length} check-ins</p>
        </div>
        <form className="row" onSubmit={mark} style={{ flexWrap: 'wrap' }}>
          <div className="searchbox" style={{ width: 300 }}>
            <Phone size={16} />
            <input className="input" placeholder="Phone, member no. or Bio ID" value={lookup} onChange={(e) => setLookup(e.target.value)} autoFocus />
          </div>
          <button className="btn primary" disabled={busy}><Fingerprint size={16} />Mark attendance</button>
        </form>
      </div>

      <div className="card">
        <div className="card-head">
          <div className="tabs">
            {TABS.map(([k, t]) => (
              <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{t}<span className="cnt">{counts[k]}</span></button>
            ))}
          </div>
          <div className="row">
            <input type="date" className="input sm" style={{ width: 160 }} value={date} max={isoDate()} onChange={(e) => e.target.value && setDate(e.target.value)} />
            <label className="row muted" style={{ gap: 8, fontSize: 13, fontWeight: 600 }}>
              <button type="button" className={`switch ${auto ? 'on' : ''}`} onClick={() => setAuto(!auto)} aria-label="Auto refresh" />
              Auto refresh (5s)
            </label>
          </div>
        </div>
        <div className="table-tools">
          <div className="searchbox grow" style={{ maxWidth: 320 }}>
            <Search size={16} />
            <input className="input sm" placeholder="Filter by name or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="grow" />
          <PageSize value={pageSize} onChange={setPageSize} />
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr><th>Member</th><th>Contact</th><th>Package</th><th>Expiry status</th><th>Expiry date</th><th>Due fees</th><th>Due date</th><th>Punch in</th><th>Out</th><th className="right">Actions</th></tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? <EmptyRow cols={10} loading={loading} text="No check-ins for this view" /> : pageRows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div className="person">
                      <Avatar name={r.m.full_name} src={r.m.photo_url} />
                      <div><b>{r.m.full_name}</b><span className="chip">{r.m.group_name}</span></div>
                    </div>
                  </td>
                  <td className="num"><span className="row" style={{ gap: 6 }}><Phone size={13} className="faint" />{r.m.phone}</span></td>
                  <td>{r.m.package_name ? <span>{r.m.package_name} {r.m.plan_type === 'pt' && <span className="badge orange">PT</span>}</span> : <span className="faint">—</span>}</td>
                  <td><ExpiryBadge endDate={r.m.end_date} onDate={date} expiringDays={settings.expiring_days} /></td>
                  <td>{fmtDate(r.m.end_date)}</td>
                  <td>{Number(r.m.due) > 0 ? <span className="badge red">{inr(r.m.due)}</span> : <span className="badge green"><CheckCircle2 size={13} />Paid</span>}</td>
                  <td>{r.m.due_date ? fmtDate(r.m.due_date) : <span className="faint">—</span>}</td>
                  <td>
                    <div className="row" style={{ gap: 6 }}>
                      <span className="badge blue"><Clock size={12} />{fmtTime(r.punch_time)}</span>
                      <span className={`badge ${r.source === 'bio' ? 'violet' : 'gray'}`}>{r.source === 'bio' ? 'Bio' : 'Manual'}</span>
                    </div>
                  </td>
                  <td>
                    {r.punch_out
                      ? <span className="badge gray" title={`Out at ${fmtTime(r.punch_out)}`}><LogOut size={12} />{fmtTime(r.punch_out)} · {stayLength(r.punch_time, r.punch_out)}</span>
                      : r.punch_date === isoDate()
                        ? <span className="row" style={{ gap: 6 }}><span className="badge green">Inside · {stayLength(r.punch_time, nowTime())}</span><button className="btn sm" onClick={() => markOut(r)}><LogOut size={13} />Mark out</button></span>
                        : <span className="faint">—</span>}
                  </td>
                  <td className="right">
                    <Link className="act" title="Open profile" to={`/admin/members/${r.m.id}`}><ExternalLink size={15} /></Link>
                    <button className="act red" title="Remove punch" onClick={() => removePunch(r)}><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={page} pageSize={pageSize} total={filtered.length} onPage={setPage} />
      </div>
    </>
  )
}
