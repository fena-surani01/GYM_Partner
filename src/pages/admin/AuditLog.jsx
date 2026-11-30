import { useEffect, useState } from 'react'
import { supabase, qc } from '../../lib/supabase'
import { Pager, EmptyRow, useUi } from '../../components/ui'

const TONE = { insert: 'green', create: 'green', update: 'blue', delete: 'red', deactivate: 'red', activate: 'green', reset_password: 'amber' }

export default function AuditLog() {
  const { fail } = useUi()
  const [rows, setRows] = useState(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [tab, setTab] = useState('audit')
  const size = 25

  useEffect(() => {
    setRows(null)
    const from = (page - 1) * size
    const query = tab === 'audit'
      ? supabase.from('audit_logs').select('*', { count: 'exact' }).order('created_at', { ascending: false })
      : supabase.from('email_logs').select('*', { count: 'exact' }).order('sent_at', { ascending: false })
    qc(query.range(from, from + size - 1)).then((r) => { setRows(r.data); setTotal(r.count) }).catch(fail)
  }, [page, tab, fail])

  return (
    <>
      <div className="page-head"><div><span className="kicker">Settings</span><h1>Audit log</h1><p>Who changed what, and every login email sent.</p></div></div>
      <div className="card">
        <div className="card-head">
          <div className="tabs">
            <button className={`tab ${tab === 'audit' ? 'on' : ''}`} onClick={() => { setRows(null); setTab('audit'); setPage(1) }}>Changes</button>
            <button className={`tab ${tab === 'email' ? 'on' : ''}`} onClick={() => { setRows(null); setTab('email'); setPage(1) }}>Emails</button>
          </div>
        </div>
        <div className="table-wrap">
          {tab === 'audit' ? (
            <table className="tbl">
              <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Area</th><th>Record</th></tr></thead>
              <tbody>
                {(rows || []).length === 0 ? <EmptyRow cols={5} loading={!rows} /> : rows.map((r) => (
                  <tr key={r.id}>
                    <td className="num muted">{new Date(r.created_at).toLocaleString('en-IN')}</td>
                    <td>{r.actor_email || <span className="faint">system</span>}</td>
                    <td><span className={`badge ${TONE[r.action] || 'gray'}`}>{(r.action || '').replace('_', ' ')}</span></td>
                    <td style={{ textTransform: 'capitalize' }}>{r.entity.replace(/_/g, ' ')}</td>
                    <td className="muted mono" style={{ fontSize: 12 }}>{r.details?.username || r.entity_id || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="tbl">
              <thead><tr><th>When</th><th>To</th><th>Subject</th><th>Status</th></tr></thead>
              <tbody>
                {(rows || []).length === 0 ? <EmptyRow cols={4} loading={!rows} /> : rows.map((r) => (
                  <tr key={r.id}>
                    <td className="num muted">{new Date(r.sent_at).toLocaleString('en-IN')}</td>
                    <td>{r.to_email}</td><td>{r.subject}</td>
                    <td>{r.status === 'sent' ? <span className="badge green">Sent</span> : <span className="badge red" title={r.error}>Failed · {r.error}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <Pager page={page} pageSize={size} total={total} onPage={setPage} />
      </div>
    </>
  )
}
