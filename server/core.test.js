import { describe, test, expect, vi } from 'vitest'
import { handle, generatePassword, validateUser, passwordProblem } from './core.js'

// In-memory fake of everything index.ts provides. sendMail is the mocked mail transport.
function fakeDeps({ mailFails = false } = {}) {
  const profiles = new Map()
  const deps = {
    profiles,
    sent: [],
    emailLogs: [],
    createAuthUser: vi.fn(async ({ email }) => ({ id: `id-${email}` })),
    updateAuthUser: vi.fn(async () => {}),
    deleteAuthUser: vi.fn(async (id) => { profiles.delete(id) }),
    getProfile: async (id) => profiles.get(id) || null,
    insertProfile: async (row) => { profiles.set(row.id, row); return row },
    updateProfile: async (id, patch) => { const p = { ...profiles.get(id), ...patch }; profiles.set(id, p); return p },
    findConflict: async (username, email, exceptId) => {
      for (const p of profiles.values()) {
        if (p.id === exceptId) continue
        if (p.username === username) return 'This username is already taken.'
        if (p.email === email) return 'This email is already used by another user.'
      }
      return null
    },
    sendMail: vi.fn(async (m) => { if (mailFails) throw new Error('SMTP down'); deps.sent.push(m) }),
    logEmail: async (row) => { deps.emailLogs.push(row) },
    audit: vi.fn(async () => {}),
  }
  return deps
}

const admin = { id: 'admin-1', email: 'admin@gym.com', role: 'admin' }
const ctx = (deps) => ({ deps, actor: admin, appUrl: 'https://gym.test', gymName: 'Test Gym' })
const newUser = { username: 'Rahul.S', full_name: 'Rahul Shah', email: 'Rahul@Example.com', role: 'user', password: 'Start@1234' }

describe('admin creates a user', () => {
  test('stores profile with forced password change and emails the credentials', async () => {
    const deps = fakeDeps()
    const res = await handle('create', newUser, ctx(deps))
    expect(res.ok).toBe(true)
    expect(res.emailSent).toBe(true)
    expect(res.user).toMatchObject({ username: 'rahul.s', email: 'rahul@example.com', must_change_password: true, is_active: true })
    expect(res.user.password).toBeUndefined() // never stored on the profile
    expect(deps.sendMail).toHaveBeenCalledOnce()
    const mail = deps.sent[0]
    expect(mail.to).toBe('rahul@example.com')
    expect(mail.text).toContain('Start@1234')
    expect(mail.text).toContain('rahul.s')
    expect(mail.text).toContain('https://gym.test/login')
    expect(deps.emailLogs[0]).toMatchObject({ status: 'sent' })
    expect(JSON.stringify(deps.audit.mock.calls)).not.toContain('Start@1234')
  })

  test('email failure still creates the user and reports it', async () => {
    const deps = fakeDeps({ mailFails: true })
    const res = await handle('create', newUser, ctx(deps))
    expect(res.ok).toBe(true)
    expect(res.emailSent).toBe(false)
    expect(res.emailError).toBe('SMTP down')
    expect(deps.profiles.size).toBe(1)
    expect(deps.emailLogs[0]).toMatchObject({ status: 'failed', error: 'SMTP down' })
  })

  test('duplicate username or email is rejected', async () => {
    const deps = fakeDeps()
    await handle('create', newUser, ctx(deps))
    const dupe = await handle('create', { ...newUser, email: 'other@x.com' }, ctx(deps))
    expect(dupe).toMatchObject({ ok: false, status: 409 })
    const dupe2 = await handle('create', { ...newUser, username: 'other' }, ctx(deps))
    expect(dupe2.error).toMatch(/email/)
  })

  test('weak password is rejected before anything is created', async () => {
    const deps = fakeDeps()
    const res = await handle('create', { ...newUser, password: 'short' }, ctx(deps))
    expect(res.status).toBe(400)
    expect(deps.createAuthUser).not.toHaveBeenCalled()
  })
})

describe('manage users', () => {
  test('reset password generates a new one, forces change and emails it', async () => {
    const deps = fakeDeps()
    const { user } = await handle('create', newUser, ctx(deps))
    await deps.updateProfile(user.id, { must_change_password: false })
    const res = await handle('reset_password', { id: user.id }, ctx(deps))
    expect(res.user.must_change_password).toBe(true)
    const newPw = deps.updateAuthUser.mock.calls.at(-1)[1].password
    expect(passwordProblem(newPw)).toBe('')
    expect(deps.sent.at(-1).text).toContain(newPw)
  })

  test('deactivate bans the login; admin cannot deactivate or delete self', async () => {
    const deps = fakeDeps()
    const { user } = await handle('create', newUser, ctx(deps))
    const res = await handle('set_active', { id: user.id, active: false }, ctx(deps))
    expect(res.user.is_active).toBe(false)
    expect(deps.updateAuthUser).toHaveBeenCalledWith(user.id, { banned: true })
    deps.profiles.set(admin.id, { ...admin, username: 'admin', full_name: 'Admin', is_active: true })
    expect((await handle('set_active', { id: admin.id, active: false }, ctx(deps))).status).toBe(400)
    expect((await handle('delete', { id: admin.id }, ctx(deps))).status).toBe(400)
  })
})

test('generated passwords are strong and varied', () => {
  const a = generatePassword()
  expect(a).toHaveLength(12)
  expect(passwordProblem(a)).toBe('')
  expect(generatePassword()).not.toBe(a)
})

test('validateUser normalises input and drops member link for admins', () => {
  const { value } = validateUser({ username: ' Admin2 ', full_name: 'A B', email: 'X@Y.COM', role: 'admin', member_id: 'm1' })
  expect(value).toMatchObject({ username: 'admin2', email: 'x@y.com', member_id: null })
  expect(validateUser({ username: 'a', full_name: 'x', email: 'bad' }).error).toBeTruthy()
})
