import { useEffect, useState } from 'react'
import { Mail, Send, Loader2, ShieldCheck, KeyRound, ExternalLink, CheckCircle2, Server, Lock } from 'lucide-react'
import { supabase, q } from '../../lib/supabase'
import { useApp } from '../../lib/app'
import { Field, Spinner, useUi } from '../../components/ui'
import { sendTestEmail } from '../../lib/users'

// Gmail's SMTP server and port never change, so the admin only enters the address and App password.
const HOST = 'smtp.gmail.com'
const PORT = 465

const STEPS = [
  { icon: ShieldCheck, title: 'Turn on 2-Step Verification', text: 'Google only allows App passwords when 2-Step Verification is on for your Gmail account.', link: 'https://myaccount.google.com/signinoptions/twosv', linkText: 'Open 2-Step Verification' },
  { icon: KeyRound, title: 'Create an App password', text: 'Type a name such as "Gym app" and click Create. Google shows a 16-letter password once, so copy it.', link: 'https://myaccount.google.com/apppasswords', linkText: 'Open App passwords' },
  { icon: Mail, title: 'Paste it here and save', text: 'Enter the same Gmail address and the 16-letter password, then click Save.' },
  { icon: Send, title: 'Send a test email', text: 'Check your inbox (and the Spam folder the first time). When it arrives, new members will get their login automatically.' },
]

export default function EmailSettings() {
  const { profile, settings } = useApp()
  const { toast, fail } = useUi()
  const [f, setF] = useState(null)
  const [savedPass, setSavedPass] = useState(false)
  const [busy, setBusy] = useState('')

  useEffect(() => {
    q(supabase.from('mail_settings').select('smtp_user, smtp_pass, from_name').eq('id', 1).maybeSingle())
      .then((r) => { setF({ smtp_user: r?.smtp_user || '', smtp_pass: '', from_name: r?.from_name || '' }); setSavedPass(Boolean(r?.smtp_pass)) })
      .catch((e) => { setF(false); console.error(e) })
  }, [])

  if (f === null) return <Spinner />
  if (f === false) {
    return <div className="alert amber">Email settings need <b>&nbsp;supabase/004_mail.sql&nbsp;</b> to be run once in Supabase → SQL Editor.</div>
  }
  const ready = savedPass && f.smtp_user
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const save = async (e) => {
    e?.preventDefault()
    setBusy('save')
    try {
      const row = { smtp_user: f.smtp_user.trim(), from_name: f.from_name.trim() || null, smtp_host: HOST, smtp_port: PORT, updated_at: new Date().toISOString() }
      if (f.smtp_pass) row.smtp_pass = f.smtp_pass.replace(/\s+/g, '') // Google shows App passwords with spaces
      await q(supabase.from('mail_settings').update(row).eq('id', 1))
      if (f.smtp_pass) { setSavedPass(true); setF({ ...f, smtp_pass: '' }) }
      toast('Email settings saved')
      return true
    } catch (err) { fail(err); return false } finally { setBusy('') }
  }
  const test = async () => {
    if (f.smtp_pass && !(await save())) return
    setBusy('test')
    try {
      const r = await sendTestEmail(profile.email)
      toast(`Test email sent to ${r.to}. Check the inbox (and Spam).`, 'success', 8000)
    } catch (err) { fail(err) } finally { setBusy('') }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <span className="kicker">Settings</span>
          <h1>Email settings</h1>
          <p>The Gmail account that sends members their username and password. Free for about 500 emails a day.</p>
        </div>
        {ready ? <span className="badge green" style={{ fontSize: 13, padding: '8px 14px' }}><CheckCircle2 size={15} />Email is set up</span>
          : <span className="badge amber" style={{ fontSize: 13, padding: '8px 14px' }}>Not set up yet</span>}
      </div>

      <div className="email-grid">
        <form className="card" onSubmit={save}>
          <div className="card-head"><h3 className="row"><Mail size={18} />Sender account</h3></div>
          <div className="card-body stack">
            <Field label="Gmail address" hint="Emails to members are sent from this address">
              <input className="input lg" type="email" required value={f.smtp_user} onChange={set('smtp_user')} placeholder="yourgym@gmail.com" />
            </Field>
            <Field label="App password" hint={savedPass ? 'A password is saved. Leave this empty to keep it, or paste a new one to replace it.' : 'The 16-letter password from Google (not your normal Gmail password)'}>
              <input className="input lg mono" type="password" value={f.smtp_pass} onChange={set('smtp_pass')} placeholder={savedPass ? '•••• •••• •••• ••••' : 'abcd efgh ijkl mnop'} autoComplete="new-password" required={!savedPass} />
            </Field>
            <Field label="Sender name" hint="Members see this as who the email is from">
              <input className="input lg" value={f.from_name} onChange={set('from_name')} placeholder={settings.gym_name} />
            </Field>
            <div className="fixed-server">
              <Server size={16} />
              <div className="grow"><b>Mail server</b><span>{HOST} · port {PORT} (SSL)</span></div>
              <span className="badge gray"><Lock size={12} />Fixed for Gmail</span>
            </div>
          </div>
          <div className="modal-foot" style={{ borderRadius: '0 0 16px 16px' }}>
            <button type="button" className="btn lg" onClick={test} disabled={Boolean(busy) || (!savedPass && !f.smtp_pass)}>
              {busy === 'test' ? <Loader2 size={16} className="spin" /> : <Send size={16} />}Send test email to {profile.email}
            </button>
            <button className="btn primary lg" disabled={Boolean(busy)}>{busy === 'save' && <Loader2 size={16} className="spin" />}Save</button>
          </div>
        </form>

        <div className="card">
          <div className="card-head"><h3>How to set up (2 minutes)</h3></div>
          <ol className="guide">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="guide-no">{i + 1}</span>
                <div>
                  <b className="row" style={{ gap: 8 }}><s.icon size={16} />{s.title}</b>
                  <p>{s.text}</p>
                  {s.link && <a className="btn sm" href={s.link} target="_blank" rel="noreferrer">{s.linkText}<ExternalLink size={13} /></a>}
                </div>
              </li>
            ))}
          </ol>
          <div className="alert blue" style={{ margin: '0 20px 20px' }}>
            Keep the App password private. If it is ever shared, delete it on Google's App passwords page and paste a new one here.
          </div>
        </div>
      </div>
    </>
  )
}
