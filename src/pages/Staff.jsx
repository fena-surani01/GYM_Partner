import { useState } from 'react'
import { Plus, Pencil } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Avatar, Modal, Field, EmptyRow, useUi } from '../components/ui'

const ROLES = { trainer: ['orange', 'Trainer'], staff: ['blue', 'Staff'], manager: ['violet', 'Manager'] }

export default function Staff() {
  const { staff, reload } = useApp()
  const { toast, fail } = useUi()
  const [editing, setEditing] = useState(null)

  const toggle = async (s) => {
    try { await q(supabase.from('staff').update({ active: !s.active }).eq('id', s.id)); await reload(); toast('Saved') } catch (e) { fail(e) }
  }

  return (
    <>
      <div className="page-head">
        <div><div className="crumb">HR</div><h1>Staff & Trainers</h1><p>People who sell plans and train members. Used in the P&L staff filter.</p></div>
        <button className="btn primary" onClick={() => setEditing({})}><Plus size={16} />Add staff</button>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Name</th><th>Phone</th><th>Role</th><th>Active</th><th className="right">Edit</th></tr></thead>
            <tbody>
              {staff.length === 0 ? <EmptyRow cols={5} text="No staff added yet" /> : staff.map((s) => (
                <tr key={s.id}>
                  <td><div className="person"><Avatar name={s.full_name} /><b>{s.full_name}</b></div></td>
                  <td className="num">{s.phone || '—'}</td>
                  <td><span className={`badge ${ROLES[s.role][0]}`}>{ROLES[s.role][1]}</span></td>
                  <td><button className={`switch ${s.active ? 'on' : ''}`} onClick={() => toggle(s)} aria-label="Active" /></td>
                  <td className="right"><button className="act" onClick={() => setEditing(s)}><Pencil size={15} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {editing && <StaffForm person={editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </>
  )
}

function StaffForm({ person, onClose, onSaved }) {
  const { toast, fail } = useUi()
  const [f, setF] = useState({ full_name: person.full_name || '', phone: person.phone || '', role: person.role || 'trainer' })
  const save = async (e) => {
    e.preventDefault()
    try {
      const row = { ...f, full_name: f.full_name.trim(), phone: f.phone.trim() || null }
      await q(person.id ? supabase.from('staff').update(row).eq('id', person.id) : supabase.from('staff').insert(row))
      await onSaved(); toast('Staff saved'); onClose()
    } catch (err) { fail(err) }
  }
  return (
    <Modal title={person.id ? 'Edit staff' : 'Add staff'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" form="staff-form">Save</button></>}>
      <form id="staff-form" className="stack" onSubmit={save}>
        <Field label="Full name *"><input className="input" required autoFocus value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
        <Field label="Phone"><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="Role">
          <div className="seg">{Object.entries(ROLES).map(([k, [, t]]) => <button type="button" key={k} className={f.role === k ? 'on' : ''} onClick={() => setF({ ...f, role: k })}>{t}</button>)}</div>
        </Field>
      </form>
    </Modal>
  )
}
