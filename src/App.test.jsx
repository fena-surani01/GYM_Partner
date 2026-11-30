import { describe, test, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter, Outlet } from 'react-router-dom'

// Fake session/profile/modules; pages are stubbed so only routing and guards are tested.
const mock = vi.hoisted(() => ({ state: null }))
vi.mock('./lib/app', async () => {
  const { moduleVisible } = await import('./lib/access')
  return {
    AppProvider: ({ children }) => children,
    useApp: () => ({ ...mock.state, canSee: (k, p) => moduleVisible(mock.state.modules, mock.state.overrides, k, p) }),
  }
})
const stub = (text) => ({ default: () => <div>{text}</div> })
vi.mock('./components/Layout', () => ({ default: () => <Outlet /> }))
vi.mock('./components/PortalLayout', () => ({ default: () => <Outlet /> }))
vi.mock('./pages/Dashboard', () => stub('ADMIN DASHBOARD'))
vi.mock('./pages/Members', () => stub('ADMIN MEMBERS'))
vi.mock('./pages/portal/PortalDashboard', () => stub('PORTAL DASHBOARD'))
vi.mock('./pages/portal/MyAttendance', () => stub('MY ATTENDANCE'))
vi.mock('./pages/Login', () => stub('LOGIN PAGE'))
vi.mock('./pages/Landing', () => stub('LANDING'))
vi.mock('./pages/AccountBlocked', () => ({ default: ({ reason }) => <div>BLOCKED {reason}</div> }))
vi.mock('./pages/ChangePassword', () => ({ default: ({ forced }) => <div>{forced ? 'FORCED PASSWORD CHANGE' : 'CHANGE PASSWORD'}</div> }))

const { Gate } = await import('./App')

const mod = (key, sort_order, extra = {}) => ({ key, sort_order, is_enabled: true, show_in_admin: true, show_in_user: true, show_on_landing: false, user_allowed: true, ...extra })
const modules = [mod('dashboard', 1), mod('members', 2, { show_in_user: false, user_allowed: false }), mod('attendance', 3, { show_in_user: false })]
const admin = { id: 'a', role: 'admin', is_active: true, must_change_password: false, full_name: 'Admin' }
const member = { id: 'u', role: 'user', is_active: true, must_change_password: false, full_name: 'Rahul', member_id: 'm1' }

function renderAt(path, state) {
  mock.state = { session: state.profile ? { user: { id: state.profile.id } } : null, modules, overrides: [], modulesReady: true, settings: {}, ...state }
  return render(<MemoryRouter initialEntries={[path]}><Gate /></MemoryRouter>)
}
afterEach(cleanup)

describe('login redirects by role', () => {
  test('admin lands on the admin dashboard', async () => {
    renderAt('/login', { profile: admin })
    expect(await screen.findByText('ADMIN DASHBOARD')).toBeTruthy()
  })
  test('member lands on the portal dashboard', async () => {
    renderAt('/login', { profile: member })
    expect(await screen.findByText('PORTAL DASHBOARD')).toBeTruthy()
  })
  test('member cannot open admin pages', async () => {
    renderAt('/admin/members', { profile: member })
    expect(screen.queryByText('ADMIN MEMBERS')).toBeNull()
    expect(await screen.findByText('PORTAL DASHBOARD')).toBeTruthy()
  })
  test('signed-out visitor is sent to login', async () => {
    renderAt('/admin/dashboard', { profile: null, session: null })
    expect(screen.getByText('LOGIN PAGE')).toBeTruthy()
  })
  test('deactivated account is blocked', async () => {
    renderAt('/portal/dashboard', { profile: { ...member, is_active: false } })
    expect(screen.getByText('BLOCKED inactive')).toBeTruthy()
  })
})

describe('forced password change', () => {
  test('first login goes to change password, whatever URL is requested', async () => {
    renderAt('/admin/dashboard', { profile: { ...admin, must_change_password: true } })
    expect(screen.getByText('FORCED PASSWORD CHANGE')).toBeTruthy()
    expect(screen.queryByText('ADMIN DASHBOARD')).toBeNull()
  })
})

describe('module guard', () => {
  test('a module switched off for members returns 404 even by direct URL', async () => {
    renderAt('/portal/attendance', { profile: member })
    expect(screen.queryByText('MY ATTENDANCE')).toBeNull()
    expect(await screen.findByText('404')).toBeTruthy()
  })
  test('a per-user override can switch it on', async () => {
    renderAt('/portal/attendance', { profile: member, overrides: [{ module_key: 'attendance', allowed: true }] })
    expect(await screen.findByText('MY ATTENDANCE')).toBeTruthy()
  })
  test('a module disabled globally is blocked for admins too', async () => {
    renderAt('/admin/members', { profile: admin, modules: modules.map((m) => (m.key === 'members' ? { ...m, is_enabled: false } : m)) })
    expect(screen.queryByText('ADMIN MEMBERS')).toBeNull()
    expect(await screen.findByText('404')).toBeTruthy()
  })
})
