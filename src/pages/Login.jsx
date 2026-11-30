import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, ArrowUpRight } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Field } from '../components/ui'
import Logo from '../components/Logo'

export default function Login() {
  const { settings } = useApp()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (err) {
      setError(err.message === 'Invalid login credentials' ? 'Wrong email or password.'
        : /banned/i.test(err.message) ? 'This account is deactivated. Please contact the gym.'
        : /rate limit|too many/i.test(err.message) ? 'Too many attempts. Please wait a few minutes.' : err.message)
      setBusy(false)
      return
    }
    supabase.rpc('touch_login').then(() => {}) // role redirect happens in App once the profile loads
  }

  return (
    <div className="login">
      <div className="login-art">
        <Link to="/"><Logo name={settings.gym_name} light /></Link>
        <div className="login-quote">
          <span className="kicker">Members & staff</span>
          <h2 className="display">No shortcuts.<br />Just <em>reps.</em></h2>
          <p>Check your plan, track your visits and download invoices — or run the whole gym from the front desk.</p>
        </div>
        <div className="login-ticker"><span>STRENGTH</span><span>SWIM</span><span>YOGA</span><span>HIIT</span><span>ZUMBA</span></div>
      </div>
      <div className="auth-page">
        <form onSubmit={submit} className="auth-card plain">
          <div>
            <span className="kicker">Sign in</span>
            <h1 className="display" style={{ fontSize: 40, marginTop: 6 }}>Welcome back</h1>
            <p className="muted" style={{ margin: '6px 0 0' }}>Use the login your gym admin sent you.</p>
          </div>
          <Field label="Email"><input className="input lg" type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label={<span className="row" style={{ justifyContent: 'space-between' }}>Password <Link to="/forgot-password" className="link">Forgot password?</Link></span>}>
            <input className="input lg" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {error && <div className="alert red">{error}</div>}
          <button className="btn primary block lg" disabled={busy}>{busy ? <Loader2 size={16} className="spin" /> : <ArrowUpRight size={18} />}Sign in</button>
          <p className="faint" style={{ fontSize: 12.5, textAlign: 'center', margin: 0 }}>No account? Accounts are created by the gym admin.</p>
        </form>
      </div>
    </div>
  )
}
