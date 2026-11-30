import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { KeyRound, Loader2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Field, useUi } from '../components/ui'
import { passwordProblem } from '../lib/calc'

// forced: first login with a default password. reset: arrived from a forgot-password link. Neither: normal change.
export default function ChangePassword({ forced, reset }) {
  const { profile, loadProfile } = useApp()
  const { toast } = useUi()
  const nav = useNavigate()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    const problem = passwordProblem(pw)
    if (problem) return setError(problem)
    if (pw !== pw2) return setError('Passwords do not match.')
    setBusy(true)
    setError('')
    const { error: err } = await supabase.auth.updateUser({ password: pw })
    if (err) {
      setError(/different from the old/i.test(err.message) ? 'Choose a password different from your current one.' : err.message)
      setBusy(false)
      return
    }
    await supabase.rpc('mark_password_changed')
    toast('Password saved')
    await loadProfile()
    nav('/', { replace: true })
  }

  const title = forced ? 'Set your own password' : reset ? 'Choose a new password' : 'Change password'
  const intro = forced
    ? `Welcome, ${profile?.full_name || ''}! You signed in with a default password. Replace it with one only you know.`
    : reset ? 'Enter a new password for your account.' : 'Enter a new password for your account.'

  return (
    <div className="auth-page full">
      <form onSubmit={submit} className="auth-card">
        <div className="stat-ic volt"><KeyRound size={22} /></div>
        <div>
          <h1 className="display" style={{ fontSize: 32 }}>{title}</h1>
          <p className="muted" style={{ margin: '6px 0 0', lineHeight: 1.6 }}>{intro}</p>
        </div>
        <Field label="New password" hint="At least 8 characters, with a letter and a number">
          <input className="input lg" type="password" required autoFocus value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
        </Field>
        <Field label="Confirm new password">
          <input className="input lg" type="password" required value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
        </Field>
        {error && <div className="alert red">{error}</div>}
        <button className="btn primary block lg" disabled={busy}>{busy && <Loader2 size={16} className="spin" />}Save password</button>
        {forced || reset
          ? <button type="button" className="btn ghost block" onClick={() => supabase.auth.signOut()}>Sign out</button>
          : <button type="button" className="btn ghost block" onClick={() => nav(-1)}>Cancel</button>}
      </form>
    </div>
  )
}
