import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MailCheck, Loader2, ArrowLeft } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { Field } from '../components/ui'

// Sends a reset link (Supabase Auth email). Same message whether or not the email exists, so accounts can't be probed.
export default function ForgotPassword({ expired }) {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` })
    setBusy(false)
    if (err && /rate limit|seconds/i.test(err.message)) return setError('Too many requests. Please wait a few minutes and try again.')
    setSent(true)
  }

  return (
    <div className="auth-page">
      <form onSubmit={submit} className="auth-card">
        <Link to="/login" className="btn ghost sm" style={{ alignSelf: 'flex-start' }}><ArrowLeft size={14} />Back to login</Link>
        <h1 className="display" style={{ fontSize: 34 }}>Forgot password</h1>
        {expired && !sent && <div className="alert amber">That reset link is invalid or has expired. Request a new one below.</div>}
        {sent ? (
          <div className="alert blue"><MailCheck size={18} />If an account exists for <b>&nbsp;{email}</b>, a reset link is on its way. It expires in 30 minutes.</div>
        ) : (
          <>
            <p className="muted" style={{ margin: 0 }}>Enter your account email and we will send you a link to set a new password.</p>
            <Field label="Email"><input className="input" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            {error && <div className="alert red">{error}</div>}
            <button className="btn primary block lg" disabled={busy}>{busy && <Loader2 size={16} className="spin" />}Send reset link</button>
          </>
        )}
      </form>
    </div>
  )
}
