import { test, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

// Renders the real admin shell (sidebar + top bar) so a runtime error can't ship as a blank page again.
const chain = () => new Proxy(() => {}, {
  get: (_, k) => (k === 'then' ? (ok) => Promise.resolve({ data: [], count: 3, error: null }).then(ok) : chain()),
  apply: () => chain(),
})
vi.mock('../lib/supabase', () => ({ supabase: { from: () => chain(), auth: { signOut: () => {} } }, q: async () => [] }))

const mod = (key, name, sort_order, extra = {}) => ({ key, name, icon: 'Box', sort_order, is_enabled: true, show_in_admin: true, ...extra })
const modules = [
  mod('dashboard', 'Dashboard', 1), mod('reports', 'Reports', 2), mod('attendance', 'Attendance', 3), mod('invoices', 'Invoices', 4),
  mod('plans', 'Plans', 5), mod('staff', 'Staff', 6), mod('members', 'Members', 7), mod('notifications', 'Notifications', 8),
  mod('users', 'Users', 9, { show_in_admin: false }), mod('settings', 'Settings', 11),
]
vi.mock('../lib/app', async () => {
  const { moduleVisible } = await import('../lib/access')
  return {
    useApp: () => ({
      settings: { gym_name: 'My Fitness Club', expiring_days: 7 }, modules, overrides: [],
      profile: { full_name: 'Fena Admin', username: 'admin', email: 'a@b.c' },
      canSee: (k, p) => moduleVisible(modules, [], k, p),
    }),
  }
})

const { default: Layout } = await import('./Layout')

test('admin shell renders menu in the requested order, website card and top bar', () => {
  render(
    <MemoryRouter initialEntries={['/admin/reports/profit-loss']}>
      <Routes><Route path="/admin/*" element={<Layout />}><Route path="*" element={<div>PAGE</div>} /></Route></Routes>
    </MemoryRouter>,
  )
  const nav = document.querySelector('nav.nav')
  const items = [...nav.querySelectorAll(':scope > div > a, :scope > div > button')].map((el) => el.textContent.trim())
  expect([...nav.querySelectorAll('.nav-label')].map((el) => el.textContent)).toEqual(['Overview', 'Business', 'Admin'])
  expect(items).toEqual(['Reports', 'Attendance', 'Invoices', 'Plans', 'Staff', 'Members', 'Modules', 'Audit Log', 'Settings'])
  expect(within(nav).queryByText('Dashboard')).toBeNull()
  expect(within(nav).queryByText('Users')).toBeNull()
  expect(screen.getByText('Your website')).toBeTruthy()
  expect(document.querySelector('.tb-hello b').textContent).toMatch(/Fena/)
  expect(screen.getByText('PAGE')).toBeTruthy()
})
