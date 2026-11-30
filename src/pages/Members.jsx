import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, Download, Upload, Search, Pencil, Trash2, Filter, X, FileDown, MailPlus, LogIn, LogOut } from 'lucide-react'
import { supabase, q, qc, fetchAll } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Avatar, PageSize, Pager, EmptyRow, useDebounced, useUi, Modal } from '../components/ui'
import { ExpiryBadge, GenderIcon } from '../components/badges'
import MemberForm from '../components/MemberForm'
import { sendMemberLogin } from '../lib/users'
import { checkIn, checkOut } from '../lib/checkin'
import { isoDate, toCsv, parseCsv, downloadFile, fmtDate } from '../lib/calc'

const COLS = 'id, member_no, full_name, phone, email, gender, address, group_name, photo_url, bio_id, status, joined_on, dob, end_date, package_name, due'

export default function Members() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const { groups, settings } = useApp()
  const { toast, fail, confirm } = useUi()
  const [rows, setRows] = useState([])
  const [loginOf, setLoginOf] = useState({}) // member id -> profile id of their portal login
  const [inside, setInside] = useState(new Map()) // member id -> today's open attendance row (checked in, not out)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState({ group: '', status: '', gender: '', plan: '' })
  const [showFilters, setShowFilters] = useState(false)
  const [selected, setSelected] = useState(new Set())
  const [editing, setEditing] = useState(null)
  const [importing, setImporting] = useState(false)
  const term = useDebounced(search.trim())
  const today = isoDate()

  // Build the filtered query; used for the table and for export.
  const build = useCallback((query) => {
    if (term) {
      const safe = term.replace(/[,()%]/g, '')
      const ors = [`full_name.ilike.%${safe}%`, `phone.ilike.%${safe}%`, `bio_id.ilike.%${safe}%`]
      if (/^\d+$/.test(safe)) ors.push(`member_no.eq.${safe}`)
      query = query.or(ors.join(','))
    }
    if (filters.group) query = query.eq('group_name', filters.group)
    if (filters.status) query = query.eq('status', filters.status)
    if (filters.gender) query = query.eq('gender', filters.gender)
    if (filters.plan === 'active') query = query.gte('end_date', today)
    if (filters.plan === 'expired') query = query.lt('end_date', today)
    if (filters.plan === 'none') query = query.is('end_date', null)
    if (filters.plan === 'due') query = query.gt('due', 0)
    return query
  }, [term, filters, today])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const from = (page - 1) * pageSize
      const res = await qc(build(supabase.from('member_status').select(COLS, { count: 'exact' }))
        .order('member_no', { ascending: false }).range(from, from + pageSize - 1))
      setRows(res.data)
      const ids = res.data.map((m) => m.id)
      const logins = ids.length ? await q(supabase.from('profiles').select('id, member_id').in('member_id', ids)) : []
      setLoginOf(Object.fromEntries(logins.map((p) => [p.member_id, p.id])))
      // Ignore errors here (e.g. 005_logo_checkout.sql not run yet): the IN marker is extra, the list must still load.
      const { data: inNow } = ids.length ? await supabase.from('attendance').select('id, member_id, punch_time').in('member_id', ids).eq('punch_date', isoDate()).is('punch_out', null) : { data: [] }
      setInside(new Map((inNow || []).map((a) => [a.member_id, a])))
      setTotal(res.count)
    } catch (e) { fail(e) } finally { setLoading(false) }
  }, [build, page, pageSize, fail])

  useEffect(() => { load() }, [load])
  useEffect(() => { setPage(1); setSelected(new Set()) }, [term, filters, pageSize])
  useEffect(() => {
    if (params.get('new')) { setEditing({}); setParams({}, { replace: true }) }
  }, [params, setParams])

  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id))
  const toggleAll = () => setSelected(allOnPage ? new Set() : new Set(rows.map((r) => r.id)))

  const remove = async (ids, label) => {
    const ok = await confirm({
      title: `Delete ${label}?`, danger: true, okText: 'Delete permanently',
      message: 'This also deletes their memberships, invoices, payments and attendance. To keep history, edit the member and set status to Inactive instead.',
    })
    if (!ok) return
    try {
      await q(supabase.from('members').delete().in('id', ids))
      toast(`${ids.length} member${ids.length > 1 ? 's' : ''} deleted`)
      setSelected(new Set())
      load()
    } catch (e) { fail(e) }
  }

  // One button: IN when outside, OUT when inside. checkIn/checkOut refresh the top-bar count.
  const gate = async (m) => {
    try {
      const row = inside.get(m.id)
      const done = row ? await checkOut(row, m.full_name, toast) : await checkIn(m, { confirm, toast, expiringDays: settings.expiring_days })
      if (done) load()
    } catch (e) { fail(e) }
  }

  const sendLogin = async (m) => {
    const has = loginOf[m.id]
    const ok = await confirm({
      title: has ? `Resend login to ${m.full_name}?` : `Send login to ${m.full_name}?`,
      message: has
        ? `A new password is generated and emailed to ${m.email}. Their old password stops working.`
        : `A portal login is created and the username and password are emailed to ${m.email}.`,
      okText: 'Send email',
    })
    if (!ok) return
    const r = await sendMemberLogin(m, has)
    toast(r.text, r.type, 8000)
    if (!has) load()
  }

  const exportCsv = async () => {
    try {
      const ids = [...selected]
      const data = await fetchAll(() => {
        const query = build(supabase.from('member_status').select(COLS)).order('member_no', { ascending: false })
        return ids.length ? query.in('id', ids) : query
      })
      const csv = toCsv(data, [
        { label: 'Member No', value: (r) => r.member_no }, { label: 'Name', value: (r) => r.full_name },
        { label: 'Phone', value: (r) => r.phone }, { label: 'Email', value: (r) => r.email },
        { label: 'Gender', value: (r) => r.gender }, { label: 'Group', value: (r) => r.group_name },
        { label: 'Address', value: (r) => r.address }, { label: 'Bio ID', value: (r) => r.bio_id },
        { label: 'Status', value: (r) => r.status }, { label: 'Joined', value: (r) => r.joined_on },
        { label: 'Package', value: (r) => r.package_name }, { label: 'Expiry', value: (r) => r.end_date },
        { label: 'Due', value: (r) => r.due },
      ])
      downloadFile(`members-${today}.csv`, csv)
      toast(`Exported ${data.length} members`)
    } catch (e) { fail(e) }
  }

  const activeFilters = Object.values(filters).filter(Boolean).length

  return (
    <>
      <div className="page-head">
        <div>
          <div className="crumb">Member</div>
          <h1>All Members</h1>
          <p>{total.toLocaleString('en-IN')} members registered</p>
        </div>
        <div className="row wrap">
          <button className="btn" onClick={() => setImporting(true)}><Upload size={16} />Import</button>
          <button className="btn" onClick={exportCsv}><Download size={16} />Export{selected.size ? ` (${selected.size})` : ''}</button>
          <button className="btn primary" onClick={() => setEditing({})}><Plus size={16} />Add member</button>
        </div>
      </div>

      <div className="card">
        <div className="table-tools">
          <div className="searchbox grow" style={{ maxWidth: 360 }}>
            <Search size={16} />
            <input className="input sm" placeholder="Search name, phone, member no or Bio ID" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <button className={`btn sm ${activeFilters ? 'dark' : ''}`} onClick={() => setShowFilters(!showFilters)}>
            <Filter size={14} />Filters{activeFilters ? ` · ${activeFilters}` : ''}
          </button>
          {selected.size > 0 && (
            <button className="btn sm danger" onClick={() => remove([...selected], `${selected.size} selected members`)}><Trash2 size={14} />Delete selected</button>
          )}
          <div className="grow" />
          <PageSize value={pageSize} onChange={setPageSize} />
        </div>
        {showFilters && (
          <div className="table-tools" style={{ background: 'var(--surface-2)' }}>
            <select className="select sm" style={{ width: 160 }} value={filters.group} onChange={(e) => setFilters({ ...filters, group: e.target.value })}>
              <option value="">All groups</option>{groups.map((g) => <option key={g}>{g}</option>)}
            </select>
            <select className="select sm" style={{ width: 150 }} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">Any status</option><option value="active">Active</option><option value="inactive">Inactive</option>
            </select>
            <select className="select sm" style={{ width: 140 }} value={filters.gender} onChange={(e) => setFilters({ ...filters, gender: e.target.value })}>
              <option value="">Any gender</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
            </select>
            <select className="select sm" style={{ width: 180 }} value={filters.plan} onChange={(e) => setFilters({ ...filters, plan: e.target.value })}>
              <option value="">Any membership</option><option value="active">Running membership</option>
              <option value="expired">Expired membership</option><option value="none">No membership</option><option value="due">Has pending dues</option>
            </select>
            {activeFilters > 0 && <button className="btn sm ghost" onClick={() => setFilters({ group: '', status: '', gender: '', plan: '' })}><X size={14} />Clear</button>}
          </div>
        )}
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th className="chk"><input type="checkbox" checked={allOnPage} onChange={toggleAll} aria-label="Select all" /></th>
                <th>No.</th><th>Member</th><th>Contact</th><th>Group</th><th>Address</th><th>Bio ID</th><th>Membership</th><th>Gender</th><th className="right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? <EmptyRow cols={10} loading={loading} text="No members match your search" /> : rows.map((m) => (
                <tr key={m.id} className="clickable" onClick={() => nav(`/admin/members/${m.id}`)}>
                  <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={selected.has(m.id)} onChange={() => toggle(m.id)} /></td>
                  <td className="num"><b>{m.member_no}</b></td>
                  <td>
                    <div className="person">
                      <Avatar name={m.full_name} src={m.photo_url} inside={inside.has(m.id)} />
                      <div><b>{m.full_name}</b><small>{m.status === 'inactive' ? <span className="badge gray">Inactive</span> : `Since ${fmtDate(m.joined_on)}`}</small></div>
                    </div>
                  </td>
                  <td className="num">{m.phone}</td>
                  <td><span className="chip">{m.group_name}</span></td>
                  <td className="muted" style={{ maxWidth: 220, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.address || '—'}</td>
                  <td className="num muted">{m.bio_id || '—'}</td>
                  <td><ExpiryBadge endDate={m.end_date} onDate={today} expiringDays={settings.expiring_days} /></td>
                  <td><GenderIcon gender={m.gender} /></td>
                  <td className="right" onClick={(e) => e.stopPropagation()}>
                    {inside.has(m.id)
                      ? <button className="gate out" title="Check out" onClick={() => gate(m)}><LogOut size={13} />Out</button>
                      : <button className="gate in" title="Check in" onClick={() => gate(m)}><LogIn size={13} />In</button>}
                    <button className="act" title={m.email ? 'Send login email' : 'Add an email to send a login'} disabled={!m.email} onClick={() => sendLogin(m)}><MailPlus size={15} /></button>
                    <button className="act" title="Edit" onClick={() => setEditing(m)}><Pencil size={15} /></button>
                    <button className="act red" title="Delete" onClick={() => remove([m.id], m.full_name)}><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={page} pageSize={pageSize} total={total} onPage={setPage} />
      </div>

      {editing && <MemberForm member={editing.id ? editing : null} onClose={() => setEditing(null)} onSaved={load} />}
      {importing && <ImportModal onClose={() => setImporting(false)} onDone={load} />}
    </>
  )
}

const TEMPLATE = 'full_name,phone,gender,group_name,address,email,bio_id\nRahul Shah,9876543210,male,Gym,"12, Green View Society",rahul@example.com,\n'

function ImportModal({ onClose, onDone }) {
  const { toast, fail } = useUi()
  const [rows, setRows] = useState([])
  const [busy, setBusy] = useState(false)
  const input = useRef(null)

  const read = async (file) => {
    const parsed = parseCsv(await file.text())
    setRows(parsed.filter((r) => r.full_name && r.phone))
  }

  const run = async () => {
    setBusy(true)
    try {
      const data = rows.map((r) => ({
        full_name: r.full_name, phone: r.phone.replace(/[^\d+]/g, ''),
        gender: ['male', 'female', 'other'].includes(r.gender?.toLowerCase()) ? r.gender.toLowerCase() : 'male',
        group_name: r.group_name || 'Gym', address: r.address || null, email: r.email || null, bio_id: r.bio_id || null,
      }))
      await q(supabase.from('members').upsert(data, { onConflict: 'phone', ignoreDuplicates: true }))
      toast(`Imported ${data.length} rows (existing phone numbers skipped)`)
      onDone()
      onClose()
    } catch (e) { fail(e) } finally { setBusy(false) }
  }

  return (
    <Modal title="Import members from CSV" onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={!rows.length || busy} onClick={run}>Import {rows.length || ''} members</button>
      </>}>
      <div className="stack">
        <div className="alert blue">Columns: <b>full_name, phone</b> (required), gender, group_name, address, email, bio_id. Members whose phone already exists are skipped.</div>
        <div className="row">
          <button className="btn" onClick={() => input.current.click()}><Upload size={16} />Choose CSV file</button>
          <button className="btn ghost" onClick={() => downloadFile('members-template.csv', TEMPLATE)}><FileDown size={16} />Download template</button>
          <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => e.target.files[0] && read(e.target.files[0])} />
        </div>
        {rows.length > 0 && (
          <div className="summary-box" style={{ maxHeight: 220, overflowY: 'auto' }}>
            {rows.slice(0, 50).map((r, i) => <div key={i} className="mline"><span>{r.full_name}</span><b>{r.phone}</b></div>)}
            {rows.length > 50 && <div className="faint">…and {rows.length - 50} more</div>}
          </div>
        )}
      </div>
    </Modal>
  )
}
