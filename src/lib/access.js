// Who sees which module. Mirrors module_allowed() in 003_portals.sql (the DB enforces it; this decides what to show).
// portal: 'admin' | 'user' | 'landing'
export function moduleVisible(modules, overrides, key, portal) {
  const m = modules.find((x) => x.key === key)
  if (!m || !m.is_enabled) return false
  if (portal === 'admin') return m.show_in_admin
  if (portal === 'landing') return m.show_on_landing
  const o = overrides.find((x) => x.module_key === key)
  return m.user_allowed && (o ? o.allowed : m.show_in_user)
}

export const ADMIN_LINKS = {
  dashboard: [{ to: '/admin/dashboard', text: 'Dashboard' }],
  members: [{ to: '/admin/members', text: 'All Members' }, { to: '/admin/members?new=1', text: 'Add Member' }],
  plans: [{ to: '/admin/memberships', text: 'Memberships' }, { to: '/admin/packages', text: 'Packages & Plans' }],
  attendance: [{ to: '/admin/attendance', text: 'Live Attendance' }],
  invoices: [{ to: '/admin/invoices', text: 'Invoices' }, { to: '/admin/invoices?type=store&sale=1', text: 'New Store Sale' }, { to: '/admin/expenses', text: 'Expenses' }],
  reports: [{ to: '/admin/reports/profit-loss', text: 'Profit & Loss' }],
  notifications: [{ to: '/admin/notifications', text: 'Announcements' }],
  staff: [{ to: '/admin/staff', text: 'Staff & Trainers' }],
  diet: [{ to: '/admin/diet', text: 'Diet Plans' }],
  users: [{ to: '/admin/users', text: 'Users & Logins' }],
  settings: [{ to: '/admin/settings', text: 'Gym Settings' }, { to: '/admin/email', text: 'Email Settings' }],
}

// Admin tools owned by the Settings module but shown as their own menu items, just above Settings.
// The website editor (/admin/landing) has its own card at the bottom of the sidebar.
export const SETTINGS_TOOLS = [
  { to: '/admin/modules', text: 'Modules', icon: 'Blocks' },
  { to: '/admin/audit', text: 'Audit Log', icon: 'ScrollText' },
]

export const PORTAL_LINKS = {
  dashboard: '/portal/dashboard', plans: '/portal/plans', attendance: '/portal/attendance',
  invoices: '/portal/invoices', diet: '/portal/diet', notifications: '/portal/notifications', profile: '/portal/profile',
}

const sorted = (modules) => [...modules].sort((a, b) => a.sort_order - b.sort_order)

// Ordered list of modules visible in a portal.
export function visibleModules(modules, overrides, portal) {
  const links = portal === 'admin' ? ADMIN_LINKS : PORTAL_LINKS
  return sorted(modules).filter((m) => links[m.key] && moduleVisible(modules, overrides, m.key, portal))
}

// Where to send someone after login: their portal's first visible module.
export function homeFor(profile, modules = [], overrides = []) {
  if (profile?.role === 'admin') {
    const first = visibleModules(modules, overrides, 'admin')[0]
    return first ? ADMIN_LINKS[first.key][0].to : '/admin/settings'
  }
  const first = visibleModules(modules, overrides, 'user')[0]
  return first ? PORTAL_LINKS[first.key] : '/portal/none'
}
