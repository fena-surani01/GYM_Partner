// Pure logic for creating/managing logins: no I/O, so Vitest can test it.
// All I/O goes through `deps` (auth admin, profiles, mailer, logs), supplied by server/index.js.

const USERNAME_RE = /^[a-z0-9._-]{3,30}$/
const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i // strict: value is also used in a PostgREST filter

export function passwordProblem(pw = '') {
  if (pw.length < 8) return 'Password must be at least 8 characters.'
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password must contain a letter and a number.'
  return ''
}

// Random strong password: at least one upper, lower, digit and symbol; no look-alike characters.
export function generatePassword(len = 12) {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '@#$%&*!?']
  const all = sets.join('')
  const rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n
  const chars = sets.map((s) => s[rnd(s.length)])
  while (chars.length < len) chars.push(all[rnd(all.length)])
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rnd(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

// Validate and normalise user fields. Returns { value } or { error }.
export function validateUser(input = {}, { requirePassword = false } = {}) {
  const v = {
    username: String(input.username || '').trim().toLowerCase(),
    full_name: String(input.full_name || '').trim(),
    email: String(input.email || '').trim().toLowerCase(),
    phone: String(input.phone || '').trim() || null,
    role: input.role === 'admin' ? 'admin' : 'user',
    member_id: input.member_id || null,
  }
  if (!USERNAME_RE.test(v.username)) return { error: 'Username: 3-30 characters, lowercase letters, numbers, dot, dash or underscore.' }
  if (v.full_name.length < 2) return { error: 'Full name is required.' }
  if (!EMAIL_RE.test(v.email)) return { error: 'Enter a valid email address.' }
  if (v.role === 'admin') v.member_id = null
  if (requirePassword) {
    const problem = passwordProblem(input.password)
    if (problem) return { error: problem }
    v.password = input.password
  }
  return { value: v }
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

// Branded, responsive HTML email (table layout + inline styles so Gmail/Outlook/phones render it the same).
export function credentialsEmail({ fullName, username, email, password, loginUrl, gymName, reset, logoUrl }) {
  const subject = reset ? `${gymName}: your new login details` : `Welcome to ${gymName}! Your member login`
  const intro = reset
    ? 'Your password has been reset by the gym. Use these new details to sign in:'
    : 'Your membership account is ready. Sign in to see your plan, visits and invoices any time.'
  const first = String(fullName).trim().split(/\s+/)[0]
  const initials = String(gymName).trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
  const text = `Hi ${first},\n\n${intro}\n\nUsername: ${username}\nEmail: ${email}\nPassword: ${password}\n\nSign in: ${loginUrl}\nYou will be asked to choose your own password after signing in.\n\n— ${gymName}`
  const row = (label, value, mono) => `
      <tr>
        <td style="padding:12px 16px;border-bottom:1px solid #ece4d3;font:600 13px Arial,sans-serif;color:#6b746e;width:38%">${label}</td>
        <td style="padding:12px 16px;border-bottom:1px solid #ece4d3;font:700 15px ${mono ? "'Courier New',monospace" : 'Arial,sans-serif'};color:#12291f;word-break:break-all">${esc(value)}</td>
      </tr>`
  const step = (n, t) => `<tr><td style="padding:6px 0;vertical-align:top;width:34px"><div style="width:24px;height:24px;border-radius:12px;background:#12291f;color:#c9a24b;font:700 12px/24px Arial,sans-serif;text-align:center">${n}</div></td><td style="padding:8px 0;font:14px/1.5 Arial,sans-serif;color:#3a433e">${t}</td></tr>`
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title>
<style>@media (max-width:600px){.wrap{padding:16px 10px!important}.pad{padding-left:20px!important;padding-right:20px!important}.h1{font-size:24px!important}}</style></head>
<body style="margin:0;padding:0;background:#f7f3ea">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f3ea"><tr><td class="wrap" align="center" style="padding:32px 16px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e6dfd0">
    <tr><td style="background:#12291f;padding:22px 28px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="width:44px;height:44px;border-radius:12px;background:#c9a24b;color:#12291f;font:800 16px/44px Arial,sans-serif;text-align:center">${logoUrl ? `<img src="${esc(logoUrl)}" width="44" height="44" alt="" style="display:block;border-radius:12px;object-fit:cover">` : esc(initials)}</td>
        <td style="padding-left:12px;font:800 18px Arial,sans-serif;letter-spacing:1px;color:#f7f3ea;text-transform:uppercase">${esc(gymName)}</td>
      </tr></table>
    </td></tr>
    <tr><td style="height:5px;background:#c9a24b;font-size:0;line-height:0">&nbsp;</td></tr>
    <tr><td class="pad" style="padding:32px 32px 8px">
      <div style="font:700 11px Arial,sans-serif;letter-spacing:2px;color:#c8613f;text-transform:uppercase">${reset ? 'Password reset' : 'Welcome aboard'}</div>
      <h1 class="h1" style="margin:8px 0 12px;font:800 28px/1.2 Arial,sans-serif;color:#12291f">Hi ${esc(first)}, ${reset ? 'here are your new details' : "you're all set!"}</h1>
      <p style="margin:0 0 22px;font:15px/1.6 Arial,sans-serif;color:#3a433e">${intro}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbf8f1;border:1px solid #e6dfd0;border-radius:12px;border-collapse:separate">
        ${row('Username', username)}${row('Email', email)}
        <tr><td style="padding:12px 16px;font:600 13px Arial,sans-serif;color:#6b746e">Password</td>
            <td style="padding:12px 16px"><span style="display:inline-block;background:#12291f;color:#c9a24b;padding:6px 12px;border-radius:8px;font:700 16px 'Courier New',monospace;letter-spacing:1px">${esc(password)}</span></td></tr>
      </table>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 8px"><tr><td style="border-radius:12px;background:#c9a24b">
        <a href="${esc(loginUrl)}" style="display:inline-block;padding:14px 28px;font:800 15px Arial,sans-serif;color:#12291f;text-decoration:none">Sign in to my account &rarr;</a>
      </td></tr></table>
      <p style="margin:0 0 24px;font:12px/1.5 Arial,sans-serif;color:#8a928c">Button not working? Copy this link: <a href="${esc(loginUrl)}" style="color:#12291f">${esc(loginUrl)}</a></p>
    </td></tr>
    <tr><td class="pad" style="padding:0 32px 28px">
      <div style="border-top:1px dashed #e6dfd0;padding-top:20px;font:700 13px Arial,sans-serif;color:#12291f;margin-bottom:6px">What happens next</div>
      <table role="presentation" cellpadding="0" cellspacing="0">
        ${step(1, 'Click the button and sign in with your email and the password above.')}
        ${step(2, 'Choose your own password (asked on first sign-in).')}
        ${step(3, 'See your plan, days left, visits and invoices.')}
      </table>
    </td></tr>
    <tr><td style="background:#f3ede0;padding:18px 32px;font:12px/1.6 Arial,sans-serif;color:#6b746e;text-align:center">
      Didn't expect this email? Please contact ${esc(gymName)} at the front desk.<br>Never share your password with anyone.
    </td></tr>
  </table>
</td></tr></table>
</body></html>`
  return { subject, text, html }
}

const fail = (status, error) => ({ status, ok: false, error })

// Send credentials; never throws. The plain password exists only inside the outgoing email.
async function deliver(deps, ctx, profile, password, reset) {
  const mail = credentialsEmail({
    fullName: profile.full_name, username: profile.username, email: profile.email, password,
    loginUrl: `${ctx.appUrl}/login`, gymName: ctx.gymName, logoUrl: ctx.logoUrl, reset,
  })
  try {
    await deps.sendMail({ to: profile.email, ...mail })
    await deps.logEmail({ to_email: profile.email, subject: mail.subject, status: 'sent' })
    return { emailSent: true }
  } catch (e) {
    const error = e?.message || String(e)
    await deps.logEmail({ to_email: profile.email, subject: mail.subject, status: 'failed', error })
    return { emailSent: false, emailError: error }
  }
}

export async function handle(action, body = {}, ctx) {
  const { deps, actor } = ctx
  const audit = (what, entityId, details) => deps.audit({ actor_id: actor.id, actor_email: actor.email, action: what, entity: 'users', entity_id: entityId, details })

  if (action === 'create') {
    const { value, error } = validateUser(body, { requirePassword: true })
    if (error) return fail(400, error)
    const clash = await deps.findConflict(value.username, value.email, null)
    if (clash) return fail(409, clash)
    const { password, ...fields } = value
    const authUser = await deps.createAuthUser({ email: fields.email, password })
    let profile
    try {
      profile = await deps.insertProfile({ id: authUser.id, ...fields, is_active: true, must_change_password: true })
    } catch (e) {
      await deps.deleteAuthUser(authUser.id) // keep auth and profiles in step
      throw e
    }
    await audit('create', profile.id, { username: profile.username, role: profile.role })
    const sent = await deliver(deps, ctx, profile, password, false)
    return { status: 201, ok: true, user: profile, ...sent }
  }

  const target = body.id ? await deps.getProfile(body.id) : null
  if (!target) return fail(404, 'User not found.')
  const self = target.id === actor.id

  if (action === 'update') {
    const { value, error } = validateUser({ ...target, ...body })
    if (error) return fail(400, error)
    if (self && value.role !== 'admin') return fail(400, 'You cannot remove your own admin role.')
    const clash = await deps.findConflict(value.username, value.email, target.id)
    if (clash) return fail(409, clash)
    if (value.email !== target.email) await deps.updateAuthUser(target.id, { email: value.email })
    const user = await deps.updateProfile(target.id, value)
    await audit('update', target.id, { username: user.username, role: user.role })
    return { status: 200, ok: true, user }
  }

  if (action === 'set_active') {
    if (self) return fail(400, 'You cannot deactivate your own account.')
    const active = Boolean(body.active)
    await deps.updateAuthUser(target.id, { banned: !active }) // banned users cannot sign in at all
    const user = await deps.updateProfile(target.id, { is_active: active })
    await audit(active ? 'activate' : 'deactivate', target.id, { username: target.username })
    return { status: 200, ok: true, user }
  }

  if (action === 'reset_password') {
    const password = generatePassword()
    await deps.updateAuthUser(target.id, { password })
    const user = await deps.updateProfile(target.id, { must_change_password: true })
    await audit('reset_password', target.id, { username: target.username })
    const sent = await deliver(deps, ctx, user, password, true)
    return { status: 200, ok: true, user, ...sent }
  }

  if (action === 'delete') {
    if (self) return fail(400, 'You cannot delete your own account.')
    await deps.deleteAuthUser(target.id) // profile row is removed by ON DELETE CASCADE
    await audit('delete', target.id, { username: target.username, email: target.email })
    return { status: 200, ok: true }
  }

  return fail(400, `Unknown action: ${action}`)
}
