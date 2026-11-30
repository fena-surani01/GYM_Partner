import { Routes, Route, Navigate } from 'react-router-dom'
import { useApp } from './lib/app'
import { homeFor } from './lib/access'
import Guard from './Guard'
import Layout from './components/Layout'
import NotFound from './pages/NotFound'
import Dashboard from './pages/Dashboard'
import Members from './pages/Members'
import MemberProfile from './pages/MemberProfile'
import Memberships from './pages/Memberships'
import Packages from './pages/Packages'
import Attendance from './pages/Attendance'
import Invoices from './pages/Invoices'
import InvoicePrint from './pages/InvoicePrint'
import Expenses from './pages/Expenses'
import Staff from './pages/Staff'
import ProfitLoss from './pages/ProfitLoss'
import Settings from './pages/Settings'
import Users from './pages/admin/Users'
import Modules from './pages/admin/Modules'
import EmailSettings from './pages/admin/EmailSettings'
import LandingEditor from './pages/admin/LandingEditor'
import Announcements from './pages/admin/Announcements'
import AuditLog from './pages/admin/AuditLog'
import Diet from './pages/admin/Diet'

export default function AdminRoutes() {
  const g = (m, el) => <Guard m={m} portal="admin">{el}</Guard>
  const { profile, modules, overrides } = useApp()
  return (
    <Routes>
      <Route index element={<Navigate to={homeFor(profile, modules, overrides)} replace />} />
      <Route path="invoices/:id/print" element={g('invoices', <InvoicePrint />)} />
      <Route element={<Layout />}>
        <Route path="dashboard" element={g('dashboard', <Dashboard />)} />
        <Route path="members" element={g('members', <Members />)} />
        <Route path="members/:id" element={g('members', <MemberProfile />)} />
        <Route path="memberships" element={g('plans', <Memberships />)} />
        <Route path="packages" element={g('plans', <Packages />)} />
        <Route path="attendance" element={g('attendance', <Attendance />)} />
        <Route path="invoices" element={g('invoices', <Invoices />)} />
        <Route path="expenses" element={g('invoices', <Expenses />)} />
        <Route path="reports/profit-loss" element={g('reports', <ProfitLoss />)} />
        <Route path="notifications" element={g('notifications', <Announcements />)} />
        <Route path="diet" element={g('diet', <Diet />)} />
        <Route path="staff" element={g('staff', <Staff />)} />
        <Route path="users" element={g('users', <Users />)} />
        <Route path="settings" element={g('settings', <Settings />)} />
        <Route path="email" element={g('settings', <EmailSettings />)} />
        <Route path="modules" element={g('settings', <Modules />)} />
        <Route path="landing" element={g('settings', <LandingEditor />)} />
        <Route path="audit" element={g('settings', <AuditLog />)} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

