import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, Search, Pencil, KeyRound, Power, Trash2, Wand2, Eye, EyeOff, SlidersHorizontal, MailWarning, Copy } from 'lucide-react'
import { supabase, q } from '../../lib/supabase'
import { useApp } from '../../lib/app'
import { adminUsers, generatePassword } from '../../lib/users'
import { Avatar, Modal, Field, EmptyRow, useUi } from '../../components/ui'
import MemberPicker from '../../components/MemberPicker'
import { fmtDate } from '../../lib/calc'

export default function Users() {
  const { profile: me } = useApp()
  const { toast, fail, confirm } = useUi()
  const [rows, setRows] = useState(null)
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [editing, setEditing] = useState(null)
  const [access, setAccess] = useState(null)
  const [mailIssue, setMailIssue] = useState(null) // { user, error } after a failed email

  const load = useCallback(async () => {
    try { setRows(await q(supabase.from('profiles').select('*, members(member_no, full_name)').order('created_at', { ascending: false }))) } catch (e) { fail(e) }
  }, [fail])
  useEffect(() => { load() }, [load])

  const list = useMemo(() => {
    const t = search.trim().toLowerCase()
    return (rows || []).filter((u) => (!role || u.role === role) && (!t || [u.username, u.full_name, u.email, u.phone].some((v) => v?.toLowerCase().includes(t))))
  }, [rows, search, role])

  const run = async (action, body, okMsg) => {
    try {
      const res = await adminUsers(action, body)
      if (res.emailSent === false) setMailIssue({ user: res.user, error: res.emailError })
      else if (okMsg) toast(okMsg)
      load()
      return res
    } catch (e) { fail(e) }
  }

  const resetPw = async (u) => {
    if (await confirm({ title: `Reset password for ${u.full_name}?`, message: 'A new default password is generated and emailed to them. They must change it at next login.', okText: 'Reset & email' })) {
      run('reset_password', { id: u.id }, `New login details emailed to ${u.email}`)
    }
  }
  const toggleActive = async (u) => {
    const ok = u.is_active
      ? await confirm({ title: `Deactivate ${u.full_name}?`, message: 'They are signed out and cannot log in until you activate them again.', danger: true, okText: 'Deactivate' })
      : true
    if (ok) run('set_active', { id: u.id, active: !u.is_active }, u.is_active ? 'User deactivated' : 'User activated')
  }
  const remove = async (u) => {
    if (await confirm({ title: `Delete ${u.full_name}?`, message: 'The login is removed permanently. Gym member records stay.', danger: true, okText: 'Delete login' })) {
      run('delete', { id: u.id }, 'User deleted')
    }
  }

  return (
    <>
      <div className="page-head">
        <div><span className="kicker">Users</span><h1>Users & logins</h1><p>People who can sign in. Only admins create accounts; login details are emailed.</p></div>
        <button className="btn primary" onClick={() => setEditing({})}><Plus size={16} />Add user</button>
      </div>

      {mailIssue && (
        <div className="alert amber" style={{ marginBottom: 16 }}>
          <MailWarning size={18} />
          <div className="grow">
            <b>{mailIssue.user.full_name}</b> was saved, but the email could not be sent: <i>{mailIssue.error}</i>
            <div style={{ marginTop: 6 }}>Fix SMTP settings, then resend. Resending creates a new default password.</div>
          </div>
          <button className="btn sm" onClick={() => { const u = mailIssue.user; setMailIssue(null); run('reset_password', { id: u.id }, `Login details emailed to ${u.email}`) }}>Resend credentials</button>
          <button className="btn sm ghost" onClick={() => setMailIssue(null)}>Dismiss</button>
        </div>
      )}

      <div className="card">
        <div className="table-tools">
          <div className="searchbox grow" style={{ maxWidth: 340 }}><Search size={16} /><input className="input sm" placeholder="Search username, name, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
          <div className="seg">
            {[['', 'All'], ['admin', 'Admins'], ['user', 'Members']].map(([k, t]) => <button key={k} className={role === k ? 'on' : ''} onClick={() => setRole(k)}>{t}</button>)}
          </div>
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>User</th><th>Email</th><th>Phone</th><th>Role</th><th>Linked member</th><th>Status</th><th>Last login</th><th className="right">Actions</th></tr></thead>
            <tbody>
              {list.length === 0 ? <EmptyRow cols={8} loading={!rows} text="No users found" /> : list.map((u) => (
                <tr key={u.id}>
                  <td><div className="person"><Avatar name={u.full_name} status={u.is_active ? 'active' : 'inactive'} /><div><b>{u.full_name}</b><small>@{u.username}</small></div></div></td>
                  <td>{u.email}</td>
                  <td className="num">{u.phone || '—'}</td>
                  <td><span className={`badge ${u.role === 'admin' ? 'ink' : 'gray'}`}>{u.role === 'admin' ? 'Admin' : 'Member'}</span></td>
                  <td>{u.members ? <span>#{u.members.member_no} {u.members.full_name}</span> : <span className="faint">—</span>}</td>
                  <td>
                    {!u.is_active ? <span className="badge red">Deactivated</span>
                      : u.must_change_password ? <span className="badge amber">Awaiting first login</span>
                      : <span className="badge green">Active</span>}
                  </td>
                  <td className="muted">{u.last_login_at ? fmtDate(u.last_login_at.slice(0, 10)) : 'Never'}</td>
                  <td className="right" style={{ whiteSpace: 'nowrap' }}>
                    <button className="act" title="Edit" onClick={() => setEditing(u)}><Pencil size={15} /></button>
                    {u.role === 'user' && <button className="act" title="Module access" onClick={() => setAccess(u)}><SlidersHorizontal size={15} /></button>}
                    <button className="act" title="Reset password & email" onClick={() => resetPw(u)}><KeyRound size={15} /></button>
                    {u.id !== me.id && <button className={`act ${u.is_active ? 'red' : 'green'}`} title={u.is_active ? 'Deactivate' : 'Activate'} onClick={() => toggleActive(u)}><Power size={15} /></button>}
                    {u.id !== me.id && <button className="act red" title="Delete" onClick={() => remove(u)}><Trash2 size={15} /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && <UserForm user={editing} onClose={() => setEditing(null)} run={run} />}
      {access && <ModuleAccess user={access} onClose={() => setAccess(null)} />}
    </>
  )
}

function UserForm({ user, onClose, run }) {
  const isNew = !user.id
  const [f, setF] = useState({
    username: user.username || '', full_name: user.full_name || '', email: user.email || '', phone: user.phone || '',
    role: user.role || 'user', password: isNew ? generatePassword() : '',
  })
  const [member, setMember] = useState(user.member_id ? { id: user.member_id, member_no: user.members?.member_no, full_name: user.members?.full_name, phone: '' } : null)
  const [show, setShow] = useState(true)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  // Picking a member pre-fills name/phone/email for convenience.
  const pick = (m) => {
    setMember(m)
    if (m && isNew) setF((x) => ({ ...x, full_name: x.full_name || m.full_name, phone: x.phone || m.phone || '', username: x.username || m.full_name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, 30) }))
  }

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    const body = { ...f, member_id: f.role === 'user' ? member?.id || null : null }
    const res = isNew ? await run('create', body, `User created · login details emailed to ${f.email}`) : await run('update', { id: user.id, ...body }, 'User updated')
    setBusy(false)
    if (res?.ok) onClose()
  }

  return (
    <Modal title={isNew ? 'Add user' : `Edit ${user.full_name}`} onClose={onClose} wide
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" form="user-form" disabled={busy}>{isNew ? 'Create & email login' : 'Save changes'}</button></>}>
      <form id="user-form" className="stack" onSubmit={save}>
        <Field label="Role">
          <div className="seg">
            <button type="button" className={f.role === 'user' ? 'on' : ''} onClick={() => setF({ ...f, role: 'user' })}>Member (portal)</button>
            <button type="button" className={f.role === 'admin' ? 'on' : ''} onClick={() => setF({ ...f, role: 'admin' })}>Admin</button>
          </div>
        </Field>
        {f.role === 'user' && <Field label="Link to gym member" hint="Their portal shows this member's plan, visits and invoices"><MemberPicker value={member} onChange={pick} /></Field>}
        <div className="grid2">
          <Field label="Username *" hint="Lowercase letters, numbers, . _ -"><input className="input" required value={f.username} onChange={set('username')} /></Field>
          <Field label="Full name *"><input className="input" required value={f.full_name} onChange={set('full_name')} /></Field>
          <Field label="Email *" hint="Login details are sent here"><input className="input" type="email" required value={f.email} onChange={set('email')} /></Field>
          <Field label="Phone"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
          {isNew && (
            <Field label="Default password *" hint="They must change it at first login" className="span2">
              <div className="row">
                <div className="grow" style={{ position: 'relative' }}>
                  <input className="input mono" type={show ? 'text' : 'password'} required value={f.password} onChange={set('password')} />
                  <button type="button" className="act" style={{ position: 'absolute', right: 4, top: 4 }} onClick={() => setShow(!show)} aria-label="Show password">{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>
                </div>
                <button type="button" className="btn" onClick={() => setF({ ...f, password: generatePassword() })}><Wand2 size={15} />Generate</button>
                <button type="button" className="btn ghost" onClick={() => navigator.clipboard?.writeText(f.password)} title="Copy"><Copy size={15} /></button>
              </div>
            </Field>
          )}
        </div>
      </form>
    </Modal>
  )
}

// Per-user override of member-portal modules. "Default" = follow the module's setting.
function ModuleAccess({ user, onClose }) {
  const { modules } = useApp()
  const { toast, fail } = useUi()
  const [rows, setRows] = useState(null)
  const usable = modules.filter((m) => m.user_allowed)

  useEffect(() => {
    q(supabase.from('user_module_access').select('*').eq('user_id', user.id))
      .then((r) => setRows(Object.fromEntries(r.map((x) => [x.module_key, x.allowed ? 'allow' : 'hide'])))).catch(fail)
  }, [user.id, fail])

  const save = async () => {
    try {
      await q(supabase.from('user_module_access').delete().eq('user_id', user.id))
      const ins = Object.entries(rows).filter(([, v]) => v !== 'default').map(([k, v]) => ({ user_id: user.id, module_key: k, allowed: v === 'allow' }))
      if (ins.length) await q(supabase.from('user_module_access').insert(ins))
      toast('Module access saved')
      onClose()
    } catch (e) { fail(e) }
  }

  return (
    <Modal title={`Module access · ${user.full_name}`} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save} disabled={!rows}>Save</button></>}>
      {!rows ? null : (
        <div className="stack" style={{ gap: 10 }}>
          <p className="muted" style={{ margin: 0 }}>Override what this member sees in their portal. Modules switched off globally stay off.</p>
          {usable.map((m) => {
            const def = m.is_enabled && m.show_in_user
            const v = rows[m.key] || 'default'
            return (
              <div key={m.key} className="row" style={{ justifyContent: 'space-between' }}>
                <span><b>{m.name}</b> {!m.is_enabled && <span className="badge gray">Off globally</span>}</span>
                <div className="seg">
                  {[['default', `Default (${def ? 'on' : 'off'})`], ['allow', 'Show'], ['hide', 'Hide']].map(([k, t]) => (
                    <button key={k} type="button" className={v === k ? 'on' : ''} onClick={() => setRows({ ...rows, [m.key]: k })}>{t}</button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Modal>
  )
}
