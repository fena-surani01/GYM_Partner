import { useCallback, useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, Megaphone } from 'lucide-react'
import { supabase, q } from '../../lib/supabase'
import { Modal, Field, EmptyRow, useUi } from '../../components/ui'
import { fmtDate } from '../../lib/calc'

const AUD = { all: 'Everyone', user: 'Members', admin: 'Admins' }

export default function Announcements() {
  const { toast, fail, confirm } = useUi()
  const [rows, setRows] = useState(null)
  const [editing, setEditing] = useState(null)
  const load = useCallback(async () => {
    try { setRows(await q(supabase.from('notifications').select('*').is('member_id', null).order('created_at', { ascending: false }))) } catch (e) { fail(e) }
  }, [fail])
  useEffect(() => { load() }, [load])

  const toggle = async (n) => { try { await q(supabase.from('notifications').update({ is_published: !n.is_published }).eq('id', n.id)); load() } catch (e) { fail(e) } }
  const remove = async (n) => {
    if (!(await confirm({ title: 'Delete announcement?', message: n.title, danger: true, okText: 'Delete' }))) return
    try { await q(supabase.from('notifications').delete().eq('id', n.id)); toast('Deleted'); load() } catch (e) { fail(e) }
  }

  return (
    <>
      <div className="page-head">
        <div><span className="kicker">Notifications</span><h1>Announcements</h1><p>Messages shown in the member portal (holiday timings, new classes, offers).</p></div>
        <button className="btn primary" onClick={() => setEditing({})}><Plus size={16} />New announcement</button>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Announcement</th><th>Audience</th><th>Date</th><th>Published</th><th className="right">Actions</th></tr></thead>
            <tbody>
              {(rows || []).length === 0 ? <EmptyRow cols={5} loading={!rows} text="No announcements yet" /> : rows.map((n) => (
                <tr key={n.id}>
                  <td><div className="person"><span className="stat-ic volt" style={{ width: 34, height: 34 }}><Megaphone size={16} /></span><div><b>{n.title}</b><small style={{ display: 'block', maxWidth: 460, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{n.body}</small></div></div></td>
                  <td><span className="chip">{AUD[n.audience]}</span></td>
                  <td>{fmtDate(n.created_at.slice(0, 10))}</td>
                  <td><button className={`switch ${n.is_published ? 'on' : ''}`} onClick={() => toggle(n)} aria-label="Published" /></td>
                  <td className="right"><button className="act" onClick={() => setEditing(n)}><Pencil size={15} /></button><button className="act red" onClick={() => remove(n)}><Trash2 size={15} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {editing && <Form n={editing} onClose={() => setEditing(null)} onSaved={load} />}
    </>
  )
}

function Form({ n, onClose, onSaved }) {
  const { toast, fail } = useUi()
  const [f, setF] = useState({ title: n.title || '', body: n.body || '', audience: n.audience || 'all' })
  const save = async (e) => {
    e.preventDefault()
    try {
      await q(n.id ? supabase.from('notifications').update(f).eq('id', n.id) : supabase.from('notifications').insert(f))
      toast('Announcement saved'); onSaved(); onClose()
    } catch (err) { fail(err) }
  }
  return (
    <Modal title={n.id ? 'Edit announcement' : 'New announcement'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" form="ann-form">Publish</button></>}>
      <form id="ann-form" className="stack" onSubmit={save}>
        <Field label="Title *"><input className="input" required autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Message"><textarea className="input" rows={5} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>
        <Field label="Audience">
          <div className="seg">{Object.entries(AUD).map(([k, t]) => <button type="button" key={k} className={f.audience === k ? 'on' : ''} onClick={() => setF({ ...f, audience: k })}>{t}</button>)}</div>
        </Field>
      </form>
    </Modal>
  )
}
