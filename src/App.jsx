import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { isConfigured } from './lib/supabase'
import { AppProvider, useApp } from './lib/app'
import { homeFor } from './lib/access'
import Landing from './pages/Landing'
import Login from './pages/Login'
import ForgotPassword from './pages/ForgotPassword'
import ChangePassword from './pages/ChangePassword'
import AccountBlocked from './pages/AccountBlocked'
import Setup, { SetupNeeded } from './pages/Setup'
import { Spinner } from './components/ui'

// Admin and member portals load on demand, so website visitors only download the landing page.
const AdminRoutes = lazy(() => import('./AdminRoutes'))
const PortalRoutes = lazy(() => import('./PortalRoutes'))

export function Gate() {
  const { session, profile, modules, overrides, modulesReady, modulesError } = useApp()
  const { pathname } = useLocation()
  if (session === undefined || (session && (profile === undefined || !modulesReady))) return <Spinner />

  // Signed out: public pages only.
  if (!session) {
    return (
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ForgotPassword expired />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }

  if (!profile || !profile.is_active) return <AccountBlocked reason={profile ? 'inactive' : 'missing'} />

  // Database not updated yet (003_portals.sql missing): say so instead of showing empty menus and 404s.
  if (modulesError || modules.length === 0) return <SetupNeeded error={modulesError} />

  // Arrived from a "forgot password" email link: the link signs them in, now they set a new password.
  if (pathname === '/reset-password') return <ChangePassword reset />

  // First login with a default password: change it before anything else.
  if (profile.must_change_password) {
    return (
      <Routes>
        <Route path="/change-password" element={<ChangePassword forced />} />
        <Route path="*" element={<Navigate to="/change-password" replace />} />
      </Routes>
    )
  }

  const isAdmin = profile.role === 'admin'
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/change-password" element={<ChangePassword />} />
      {isAdmin && <Route path="/admin/*" element={<Suspense fallback={<Spinner />}><AdminRoutes /></Suspense>} />}
      {!isAdmin && <Route path="/portal/*" element={<Suspense fallback={<Spinner />}><PortalRoutes /></Suspense>} />}
      <Route path="*" element={<Navigate to={homeFor(profile, modules, overrides)} replace />} />
    </Routes>
  )
}

export default function App() {
  if (!isConfigured) return <Setup />
  return <AppProvider><Gate /></AppProvider>
}
