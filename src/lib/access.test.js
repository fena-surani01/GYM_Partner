import { test, expect } from 'vitest'
import { moduleVisible, homeFor, visibleModules } from './access.js'

const mods = [
  { key: 'dashboard', sort_order: 1, is_enabled: true, show_in_admin: true, show_in_user: true, show_on_landing: false, user_allowed: true },
  { key: 'attendance', sort_order: 2, is_enabled: true, show_in_admin: true, show_in_user: false, show_on_landing: false, user_allowed: true },
  { key: 'plans', sort_order: 3, is_enabled: false, show_in_admin: true, show_in_user: true, show_on_landing: true, user_allowed: true },
  { key: 'users', sort_order: 4, is_enabled: true, show_in_admin: true, show_in_user: false, show_on_landing: false, user_allowed: false },
]

test('defaults, overrides and global switch', () => {
  expect(moduleVisible(mods, [], 'dashboard', 'user')).toBe(true)
  expect(moduleVisible(mods, [], 'attendance', 'user')).toBe(false)
  expect(moduleVisible(mods, [{ module_key: 'attendance', allowed: true }], 'attendance', 'user')).toBe(true)
  expect(moduleVisible(mods, [{ module_key: 'dashboard', allowed: false }], 'dashboard', 'user')).toBe(false)
  expect(moduleVisible(mods, [{ module_key: 'plans', allowed: true }], 'plans', 'user')).toBe(false) // globally off
  expect(moduleVisible(mods, [{ module_key: 'users', allowed: true }], 'users', 'user')).toBe(false) // admin-only module
  expect(moduleVisible(mods, [], 'plans', 'landing')).toBe(false)
})

test('home route follows visible modules', () => {
  expect(homeFor({ role: 'admin' }, mods, [])).toBe('/admin/dashboard')
  expect(homeFor({ role: 'user' }, mods, [])).toBe('/portal/dashboard')
  const noDash = [{ ...mods[0], show_in_user: false }, ...mods.slice(1)]
  expect(homeFor({ role: 'user' }, noDash, [{ module_key: 'attendance', allowed: true }])).toBe('/portal/attendance')
  expect(visibleModules(mods, [], 'admin').map((m) => m.key)).toEqual(['dashboard', 'attendance', 'users'])
})
