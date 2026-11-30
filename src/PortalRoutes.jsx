import { Routes, Route, Navigate } from 'react-router-dom'
import { useApp } from './lib/app'
import { homeFor } from './lib/access'
import Guard from './Guard'
import PortalLayout from './components/PortalLayout'
import NotFound from './pages/NotFound'
import InvoicePrint from './pages/InvoicePrint'
import PortalDashboard from './pages/portal/PortalDashboard'
import MyPlans from './pages/portal/MyPlans'
import MyAttendance from './pages/portal/MyAttendance'
import MyInvoices from './pages/portal/MyInvoices'
import MyNotifications from './pages/portal/MyNotifications'
import MyProfile from './pages/portal/MyProfile'
import MyDiet from './pages/portal/MyDiet'

export default function PortalRoutes() {
  const g = (m, el) => <Guard m={m} portal="user">{el}</Guard>
  const { profile, modules, overrides } = useApp()
  return (
    <Routes>
      <Route index element={<Navigate to={homeFor(profile, modules, overrides)} replace />} />
      <Route path="invoices/:id/print" element={g('invoices', <InvoicePrint />)} />
      <Route element={<PortalLayout />}>
        <Route path="dashboard" element={g('dashboard', <PortalDashboard />)} />
        <Route path="plans" element={g('plans', <MyPlans />)} />
        <Route path="attendance" element={g('attendance', <MyAttendance />)} />
        <Route path="invoices" element={g('invoices', <MyInvoices />)} />
        <Route path="notifications" element={g('notifications', <MyNotifications />)} />
        <Route path="diet" element={g('diet', <MyDiet />)} />
        <Route path="profile" element={g('profile', <MyProfile />)} />
        <Route path="none" element={<NotFound text="No sections are switched on for your account yet. Please contact the gym." />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

