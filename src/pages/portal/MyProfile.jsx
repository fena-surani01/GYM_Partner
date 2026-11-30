import { useNavigate } from 'react-router-dom'
import { KeyRound } from 'lucide-react'
import { supabase, q } from '../../lib/supabase'
import { useApp } from '../../lib/app'
import { Avatar, Spinner } from '../../components/ui'
import { usePortal } from './usePortal'
import { fmtDate } from '../../lib/calc'

export default function MyProfile() {
  const { profile } = useApp()
  const nav = useNavigate()
  const d = usePortal((id) => q(supabase.from('members').select('*').eq('id', id).maybeSingle()))
  if (!d) return <Spinner />
  const m = d.unlinked ? null : d
  return (
    <>
      <div className="page-head"><div><span className="kicker">Profile</span><h1>My profile</h1></div>
        <button className="btn" onClick={() => nav('/change-password')}><KeyRound size={16} />Change password</button></div>
      <div className="card" style={{ maxWidth: 720 }}>
        <div className="hero-band" />
        <div style={{ padding: '0 22px 22px', marginTop: -38 }}>
          <Avatar name={profile.full_name} src={m?.photo_url} size="lg" />
          <h2 style={{ marginTop: 10 }}>{profile.full_name}</h2>
          <p className="muted" style={{ margin: '2px 0 18px' }}>@{profile.username}</p>
          <dl className="kv">
            <dt>Email</dt><dd>{profile.email}</dd>
            <dt>Phone</dt><dd>{m?.phone || profile.phone || '—'}</dd>
            {m && <><dt>Member no.</dt><dd>#{m.member_no}</dd>
              <dt>Group</dt><dd>{m.group_name}</dd>
              <dt>Joined</dt><dd>{fmtDate(m.joined_on)}</dd>
              <dt>Address</dt><dd>{m.address || '—'}</dd></>}
          </dl>
          <p className="faint" style={{ fontSize: 12.5, marginTop: 18 }}>To change your details, please ask the front desk.</p>
        </div>
      </div>
    </>
  )
}
