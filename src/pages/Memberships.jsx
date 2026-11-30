import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, CreditCard } from 'lucide-react'
import { supabase, qc } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Avatar, PageSize, Pager, EmptyRow, useDebounced, useUi } from '../components/ui'
import { ExpiryBadge } from '../components/badges'
import SellMembership from '../components/SellMembership'
import MemberPicker from '../components/MemberPicker'
import { Modal } from '../components/ui'
import { isoDate, addDays, fmtDate } from '../lib/calc'

const TABS = [['running', 'Running'], ['expiring', 'Expiring soon'], ['expired', 'Expired'], ['cancelled', 'Cancelled']]

export default function Memberships() {
  const nav = useNavigate()
  const { settings } = useApp()
  const { fail } = useUi()
  const [tab, setTab] = useState('running')
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [picking, setPicking] = useState(false)
  const [member, setMember] = useState(null)
  const term = useDebounced(search.trim())
  const today = isoDate()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      let query = supabase.from('memberships')
        .select('*, members!inner(id, member_no, full_name, phone, photo_url, status), packages(name, plan_type)', { count: 'exact' })
      if (tab === 'cancelled') query = query.eq('status', 'cancelled')
      else query = query.eq('status', 'active')
      if (tab === 'running') query = query.gte('end_date', today)
      if (tab === 'expiring') query = query.gte('end_date', today).lte('end_date', addDays(today, settings.expiring_days))
      if (tab === 'expired') query = query.lt('end_date', today)
      if (term) {
        const safe = term.replace(/[,()%]/g, '')
        query = query.or(`full_name.ilike.%${safe}%,phone.ilike.%${safe}%`, { referencedTable: 'members' })
      }
      const start = (page - 1) * pageSize
      const res = await qc(query.order('end_date', { ascending: tab !== 'expired' && tab !== 'cancelled' }).range(start, start + pageSize - 1))
      setRows(res.data)
      setTotal(res.count)
    } catch (e) { fail(e) } finally { setLoading(false) }
  }, [tab, term, page, pageSize, today, settings.expiring_days, fail])

  useEffect(() => { load() }, [load])
  useEffect(() => setPage(1), [tab, term, pageSize])

  return (
    <>
      <div className="page-head">
        <div><div className="crumb">Memberships</div><h1>All Memberships</h1><p>Every plan sold, by status</p></div>
        <button className="btn primary" onClick={() => setPicking(true)}><CreditCard size={16} />Sell membership</button>
      </div>
      <div className="card">
        <div className="card-head">
          <div className="tabs">{TABS.map(([k, t]) => <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{t}</button>)}</div>
        </div>
        <div className="table-tools">
          <div className="searchbox grow" style={{ maxWidth: 320 }}><Search size={16} /><input className="input sm" placeholder="Search member name or phone" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <div className="grow" />
          <PageSize value={pageSize} onChange={setPageSize} />
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Member</th><th>Package</th><th>Type</th><th>Start</th><th>End</th><th>Status</th></tr></thead>
            <tbody>
              {rows.length === 0 ? <EmptyRow cols={6} loading={loading} /> : rows.map((r) => (
                <tr key={r.id} className="clickable" onClick={() => nav(`/admin/members/${r.members.id}`)}>
                  <td><div className="person"><Avatar name={r.members.full_name} src={r.members.photo_url} status={r.members.status} /><div><b>{r.members.full_name}</b><small>#{r.members.member_no} · {r.members.phone}</small></div></div></td>
                  <td><b style={{ fontWeight: 600 }}>{r.packages?.name}</b> {r.packages?.plan_type === 'pt' && <span className="badge orange">PT</span>}</td>
                  <td style={{ textTransform: 'capitalize' }}>{r.kind}</td>
                  <td>{fmtDate(r.start_date)}</td><td>{fmtDate(r.end_date)}</td>
                  <td>{r.status === 'cancelled' ? <span className="badge gray">Cancelled</span> : r.start_date > today ? <span className="badge blue">Upcoming</span> : <ExpiryBadge endDate={r.end_date} onDate={today} expiringDays={settings.expiring_days} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={page} pageSize={pageSize} total={total} onPage={setPage} />
      </div>
      {picking && !member && (
        <Modal title="Sell membership — choose member" onClose={() => setPicking(false)}>
          <MemberPicker value={null} onChange={(m) => { setMember(m); setPicking(false) }} />
        </Modal>
      )}
      {member && <SellMembership member={member} onClose={() => setMember(null)} onDone={load} />}
    </>
  )
}
