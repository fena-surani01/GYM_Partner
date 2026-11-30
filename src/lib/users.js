import { supabase } from './supabase'

// Call the app server (server/index.js). Throws with a readable message.
async function api(path, body) {
  const { data: { session } } = await supabase.auth.getSession()
  let res, data
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
      body: JSON.stringify(body),
    })
    data = await res.json()
  } catch {
    throw new Error('The login/email server is not running. Start the app with "npm run dev".')
  }
  if (!res.ok) throw new Error(data.error || `Server error ${res.status}`)
  return data
}

export const adminUsers = (action, body = {}) => api('/api/admin-users', { action, ...body })
export const sendTestEmail = (to) => api('/api/test-email', { to })

// Client-side generator for the "Generate" button (server validates again).
export function generatePassword(len = 12) {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '@#$%&*!?']
  const all = sets.join('')
  const rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n
  const chars = sets.map((s) => s[rnd(s.length)])
  while (chars.length < len) chars.push(all[rnd(all.length)])
  for (let i = chars.length - 1; i > 0; i--) { const j = rnd(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]] }
  return chars.join('')
}

// Unique, readable username for a member login: "rahul.shah" + member number -> "rahul.shah23".
export function usernameFor(fullName, memberNo) {
  const base = fullName.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 22) || 'member'
  return `${base}${memberNo}`
}

// Create a member's portal login (first time) or reset it (again), and email the details.
// Returns { text, type } ready for a toast. Never throws, so callers keep the member record either way.
export async function sendMemberLogin(member, profileId) {
  try {
    const res = profileId
      ? await adminUsers('reset_password', { id: profileId })
      : await adminUsers('create', {
        username: usernameFor(member.full_name, member.member_no), full_name: member.full_name, email: member.email,
        phone: member.phone, role: 'user', member_id: member.id, password: generatePassword(),
      })
    if (res.emailSent) return { type: 'success', text: `Login email sent to ${member.email} (username: ${res.user.username}).` }
    return { type: 'warn', text: `Login ${profileId ? 'reset' : 'created'}, but the email failed: ${res.emailError}` }
  } catch (err) {
    return { type: 'error', text: `No login email sent: ${err.message}` }
  }
}
