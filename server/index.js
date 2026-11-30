// App server: creates member/staff logins and sends their emails, and serves the built React app.
// Runs on Node next to React, so the mail password and the Supabase secret key never reach the browser.
import express from 'express'
import nodemailer from 'nodemailer'
import { createClient } from '@supabase/supabase-js'
import ws from 'ws' // Node 20 has no built-in WebSocket; supabase-js needs one to construct its client
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { handle } from './core.js'

try { process.loadEnvFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env')) } catch { /* hosts set env vars directly */ }

const PORT = Number(process.env.PORT || 8787)
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY
const db = SUPABASE_URL && SERVICE_KEY
  ? createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { transport: ws } })
  : null

const must = ({ data, error }) => {
  if (error) throw new Error(error.message)
  return data
}

// Mail settings come from Admin → Settings → Email (mail_settings table); .env SMTP_* values are a fallback.
async function getMailer() {
  const s = must(await db.from('mail_settings').select('*').eq('id', 1).maybeSingle()) || {}
  const gym = must(await db.from('app_settings').select('gym_name').eq('id', 1).maybeSingle())?.gym_name || 'Our Gym'
  const user = s.smtp_user || process.env.SMTP_USER
  const pass = s.smtp_pass || process.env.SMTP_PASS
  if (!user || !pass) throw new Error('Email is not set up yet. Admin → Settings → Email: enter the Gmail address and App password.')
  const port = Number(s.smtp_port || process.env.SMTP_PORT || 465)
  const transport = nodemailer.createTransport({
    host: s.smtp_host || process.env.SMTP_HOST || 'smtp.gmail.com', port, secure: port === 465, auth: { user, pass },
  })
  return { gym, send: (m) => transport.sendMail({ from: `"${s.from_name || gym}" <${user}>`, ...m }) }
}

const app = express()
app.use(express.json({ limit: '100kb' }))

// Only an active admin may call these endpoints.
async function requireAdmin(req, res, next) {
  if (!db) return res.status(500).json({ error: 'Server is missing SUPABASE_SERVICE_KEY in .env (see README).' })
  try {
    const token = (req.get('authorization') || '').replace(/^Bearer\s+/i, '')
    const { data } = await db.auth.getUser(token)
    if (!data?.user) return res.status(401).json({ error: 'Please sign in again.' })
    const actor = must(await db.from('profiles').select('*').eq('id', data.user.id).maybeSingle())
    if (!actor || actor.role !== 'admin' || !actor.is_active) return res.status(403).json({ error: 'Only admins can do this.' })
    req.actor = actor
    next()
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
}

app.post('/api/admin-users', requireAdmin, async (req, res) => {
  try {
    const { action, ...body } = req.body || {}
    let mailer = null
    const deps = {
      createAuthUser: async ({ email, password }) => must(await db.auth.admin.createUser({ email, password, email_confirm: true })).user,
      updateAuthUser: async (id, p) => {
        const attrs = {}
        if (p.email) Object.assign(attrs, { email: p.email, email_confirm: true })
        if (p.password) attrs.password = p.password
        if (p.banned !== undefined) attrs.ban_duration = p.banned ? '876000h' : 'none'
        must(await db.auth.admin.updateUserById(id, attrs))
      },
      deleteAuthUser: async (id) => { must(await db.auth.admin.deleteUser(id)) },
      getProfile: async (id) => must(await db.from('profiles').select('*').eq('id', id).maybeSingle()),
      insertProfile: async (row) => must(await db.from('profiles').insert(row).select().single()),
      updateProfile: async (id, patch) => must(await db.from('profiles').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id).select().single()),
      findConflict: async (username, email, exceptId) => {
        let query = db.from('profiles').select('id, username, email').or(`username.eq.${username},email.eq.${email}`)
        if (exceptId) query = query.neq('id', exceptId)
        const rows = must(await query)
        if (rows.some((r) => r.username === username)) return 'This username is already taken.'
        if (rows.some((r) => r.email === email)) return 'This email is already used by another user.'
        return null
      },
      sendMail: async (m) => { mailer ||= await getMailer(); await mailer.send(m) },
      logEmail: async (row) => { await db.from('email_logs').insert(row) },
      audit: async (row) => { await db.from('audit_logs').insert(row) },
    }
    const brand = must(await db.from('app_settings').select('*').eq('id', 1).maybeSingle()) || {}
    const gymName = brand.gym_name || 'Our Gym'
    // Login link points at whatever address the admin is using (localhost now, the real domain later).
    const appUrl = process.env.APP_URL || req.get('origin') || `http://localhost:5173`
    const result = await handle(action, body, { deps, actor: req.actor, appUrl, gymName, logoUrl: brand.logo_url })
    res.status(result.status ?? 200).json(result)
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// "Send test email" button in Settings → Email.
app.post('/api/test-email', requireAdmin, async (req, res) => {
  const to = req.body?.to || req.actor.email
  try {
    const mailer = await getMailer()
    await mailer.send({ to, subject: `${mailer.gym}: test email`, text: 'Your gym app can send emails. New members will now receive their login details automatically.' })
    await db.from('email_logs').insert({ to_email: to, subject: 'Test email', status: 'sent' })
    res.json({ ok: true, to })
  } catch (e) {
    await db.from('email_logs').insert({ to_email: to, subject: 'Test email', status: 'failed', error: e.message })
    res.status(400).json({ error: friendlyMailError(e.message) })
  }
})

function friendlyMailError(msg) {
  if (/Invalid login|Username and Password not accepted|535/i.test(msg)) return 'Gmail rejected the login. Use a Google "App password" (not your normal Gmail password).'
  if (/ETIMEDOUT|ECONNREFUSED|ENOTFOUND/i.test(msg)) return `Cannot reach the mail server (${msg}). Check host/port or your internet connection.`
  return msg
}

// Production: serve the built React app (npm run build) from the same server.
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist')
if (existsSync(dist)) {
  app.use(express.static(dist))
  app.get('/{*path}', (req, res, next) => (req.path.startsWith('/api/') ? next() : res.sendFile(path.join(dist, 'index.html'))))
}

app.listen(PORT, () => {
  console.log(`Mail & login server on http://localhost:${PORT}${db ? '' : '  (WARNING: SUPABASE_SERVICE_KEY missing in .env)'}`)
})
