import { useEffect, useMemo, useState } from 'react'
import { Camera, Loader2 } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Modal, Field, Avatar, useUi } from './ui'
import { isoDate } from '../lib/calc'
import { sendMemberLogin } from '../lib/users'

const EMPTY = {
  full_name: '', phone: '', email: '', gender: 'male', dob: '', address: '',
  group_name: 'Gym', bio_id: '', status: 'active', joined_on: isoDate(), photo_url: '',
}

// Add or edit a member. onSaved(member) gets the saved row.
export default function MemberForm({ member, onClose, onSaved }) {
  const { groups } = useApp()
  const { toast, fail } = useUi()
  // Only form keys, nulls turned into '' so inputs stay controlled.
  const [f, setF] = useState(() => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, member?.[k] ?? EMPTY[k]])))
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const blobUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => blobUrl && URL.revokeObjectURL(blobUrl), [blobUrl])
  const preview = blobUrl || f.photo_url

  const save = async (e) => {
    e.preventDefault()
    const phone = f.phone.replace(/[^\d+]/g, '')
    if (!/^\+?\d{10,13}$/.test(phone)) return toast('Enter a valid phone number (10 digits).', 'error')
    const withLogin = !member?.id && Boolean(f.email.trim()) // every new member with an email gets a login, emailed automatically
    setBusy(true)
    try {
      let photo_url = f.photo_url || null
      if (file) {
        if (file.size > 3 * 1024 * 1024) throw new Error('Photo must be under 3 MB.')
        const path = `${crypto.randomUUID()}.${file.name.split('.').pop()}`
        const { error } = await supabase.storage.from('member-photos').upload(path, file)
        if (error) throw error
        photo_url = supabase.storage.from('member-photos').getPublicUrl(path).data.publicUrl
      }
      const row = {
        full_name: f.full_name.trim(), phone, email: f.email.trim() || null, gender: f.gender, dob: f.dob || null,
        address: f.address.trim() || null, group_name: f.group_name, bio_id: f.bio_id.trim() || null,
        status: f.status, joined_on: f.joined_on || isoDate(), photo_url,
      }
      const saved = member?.id
        ? await q(supabase.from('members').update(row).eq('id', member.id).select().single())
        : await q(supabase.from('members').insert(row).select().single())
      onSaved?.(saved)
      toast(member?.id ? 'Member updated' : `Member #${saved.member_no} added${withLogin ? ' · sending login email…' : ''}`)
      onClose()
      // Login + email take a few seconds (Gmail): don't keep the form waiting. sendMemberLogin never throws.
      if (withLogin) sendMemberLogin(saved).then((r) => toast(r.text, r.type === 'success' ? 'success' : 'warn', 8000))
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={member?.id ? 'Edit member' : 'Add new member'} onClose={onClose} wide
      footer={<>
        <button className="btn" type="button" onClick={onClose}>Cancel</button>
        <button className="btn primary" form="member-form" disabled={busy}>{busy && <Loader2 size={15} className="spin" />}Save member</button>
      </>}>
      <form id="member-form" onSubmit={save} className="stack">
        <div className="row" style={{ gap: 16 }}>
          <Avatar name={f.full_name || '?'} src={preview} size="lg" />
          <label className="btn sm" style={{ cursor: 'pointer' }}>
            <Camera size={15} /> {preview ? 'Change photo' : 'Upload photo'}
            <input type="file" accept="image/*" hidden onChange={(e) => setFile(e.target.files[0] || null)} />
          </label>
        </div>
        <div className="grid2">
          <Field label="Full name *"><input className="input" required value={f.full_name} onChange={set('full_name')} autoFocus /></Field>
          <Field label="Phone *" hint="Used for check-in and WhatsApp"><input className="input" required value={f.phone} onChange={set('phone')} placeholder="+91 98XXXXXXXX" /></Field>
          <Field label="Email" hint={member?.id ? undefined : 'Their portal login and password are emailed here automatically'}><input className="input" type="email" value={f.email || ''} onChange={set('email')} /></Field>
          <Field label="Date of birth"><input className="input" type="date" value={f.dob || ''} onChange={set('dob')} /></Field>
          <Field label="Gender">
            <div className="seg">
              {['male', 'female', 'other'].map((g) => (
                <button type="button" key={g} className={f.gender === g ? 'on' : ''} onClick={() => setF({ ...f, gender: g })}>{g[0].toUpperCase() + g.slice(1)}</button>
              ))}
            </div>
          </Field>
          <Field label="Group / activity">
            <select className="select" value={f.group_name} onChange={set('group_name')}>{groups.map((g) => <option key={g}>{g}</option>)}</select>
          </Field>
          <Field label="Bio ID" hint="ID enrolled on the biometric device"><input className="input" value={f.bio_id || ''} onChange={set('bio_id')} /></Field>
          <Field label="Joined on"><input className="input" type="date" value={f.joined_on || ''} onChange={set('joined_on')} /></Field>
          <Field label="Address" className="span2"><textarea className="input" value={f.address || ''} onChange={set('address')} /></Field>
          <Field label="Status">
            <div className="seg">
              {['active', 'inactive'].map((s) => (
                <button type="button" key={s} className={f.status === s ? 'on' : ''} onClick={() => setF({ ...f, status: s })}>{s === 'active' ? 'Active' : 'Inactive'}</button>
              ))}
            </div>
          </Field>
        </div>
      </form>
    </Modal>
  )
}
