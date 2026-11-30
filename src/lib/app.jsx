import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase, q } from './supabase'
import { moduleVisible } from './access'

// Session + data used on many pages (settings, staff, packages).
const AppCtx = createContext(null)
export const useApp = () => useContext(AppCtx)

const DEFAULT_SETTINGS = { gym_name: 'My Fitness Club', gst_percent: 18, expiring_days: 7 }
export const DEFAULT_GROUPS = ['Gym', 'Swimming', 'Badminton', 'Yoga', 'Aerobics', 'Table Tennis', 'General']

const loadSettings = () => q(supabase.from('app_settings').select('*').eq('id', 1).maybeSingle())

export function AppProvider({ children }) {
  const [session, setSession] = useState(undefined)
  const [profile, setProfile] = useState(undefined) // undefined = loading, null = no profile row
  const [settings, setSettings] = useState(DEFAULT_SETTINGS)
  const [staff, setStaff] = useState([])
  const [packages, setPackages] = useState([])
  const [modules, setModules] = useState([])
  const [overrides, setOverrides] = useState([])
  const [modulesReady, setModulesReady] = useState(false)
  const [modulesError, setModulesError] = useState(null) // e.g. 003_portals.sql not run yet

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  // Settings and modules are public (landing page needs them), so load them even when signed out.
  useEffect(() => {
    loadSettings().then((s) => s && setSettings(s)).catch(console.error)
  }, [])

  const uid = session?.user?.id // stable across token refreshes, unlike the session object
  const loadModules = useCallback(async () => {
    try {
      setModulesError(null)
      setModules(await q(supabase.from('modules').select('*').order('sort_order')))
      setOverrides(uid ? await q(supabase.from('user_module_access').select('*').eq('user_id', uid)) : [])
    } catch (e) {
      console.error(e)
      setModulesError(e.message || String(e))
    }
    setModulesReady(true)
  }, [uid])
  useEffect(() => {
    setModulesReady(false) // new session: wait for this user's overrides before routing (toggles later don't blank the page)
    loadModules()
  }, [loadModules])

  useEffect(() => {
    const link = document.querySelector('link[rel="icon"]')
    if (link) link.href = settings.logo_url || '/favicon.svg'
  }, [settings.logo_url])

  const canSee = useCallback((key, portal) => moduleVisible(modules, overrides, key, portal), [modules, overrides])

  const reload = useCallback(async () => {
    const [s, st, pk] = await Promise.all([
      loadSettings(),
      q(supabase.from('staff').select('*').order('full_name')),
      q(supabase.from('packages').select('*').order('activity').order('duration_days')),
    ])
    if (s) setSettings(s)
    setStaff(st)
    setPackages(pk)
  }, [])

  const loadProfile = useCallback(async () => {
    if (!session) return setProfile(null)
    try {
      setProfile(await q(supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle()))
    } catch (e) {
      console.error(e)
      setProfile(null)
    }
  }, [session])

  useEffect(() => { loadProfile() }, [loadProfile])

  // Gym data is admin-only (RLS), so only admins load it.
  useEffect(() => {
    if (profile?.role === 'admin' && profile.is_active) reload().catch(console.error)
  }, [profile, reload])

  const groups = [...new Set([...DEFAULT_GROUPS, ...packages.map((p) => p.activity)])]

  return (
    <AppCtx.Provider value={{ session, profile, loadProfile, settings, staff, packages, groups, reload, modules, overrides, loadModules, canSee, modulesReady, modulesError }}>
      {children}
    </AppCtx.Provider>
  )
}
