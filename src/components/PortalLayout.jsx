import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Menu, ExternalLink } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useApp } from '../lib/app'
import { visibleModules, PORTAL_LINKS } from '../lib/access'
import { isoDate, nowTime, fmtTime } from '../lib/calc'
import { Icon } from './icons'
import { useUnread } from '../lib/unread'
import Logo from './Logo'
import { UserMenu, Today } from './Layout'

// "You're IN / OUT" stopwatch for the signed-in member: today's total time, ticking every second while inside.
const GOAL = 3600 // ring fills at 1 hour in the gym today
const secs = (t) => { const [h, m, x = 0] = String(t).split(':').map(Number); return h * 3600 + m * 60 + x }
const hms = (n) => [Math.floor(n / 3600), Math.floor((n % 3600) / 60), n % 60].map((v) => String(v).padStart(2, '0')).join(':')

function GymStatus({ memberId }) {
  const [visits, setVisits] = useState(null)
  const [, tick] = useState(0)
  useEffect(() => {
    const load = () => supabase.from('attendance').select('punch_time, punch_out').eq('member_id', memberId).eq('punch_date', isoDate())
      .order('punch_time').then(({ data }) => setVisits(data || []))
    load()
    const t = setInterval(load, 30000)
    return () => clearInterval(t)
  }, [memberId])
  const open = visits?.find((v) => !v.punch_out)
  useEffect(() => {
    if (!open) return
    const t = setInterval(() => tick((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [open])
  if (!visits) return null

  const now = secs(nowTime())
  const total = visits.reduce((s, v) => s + Math.max((v.punch_out ? secs(v.punch_out) : now) - secs(v.punch_time), 0), 0)
  const R = 15, C = 2 * Math.PI * R
  const ring = (
    <svg viewBox="0 0 36 36" className="gs-ring" aria-hidden="true">
      <circle cx="18" cy="18" r={R} className="gs-track" />
      <circle cx="18" cy="18" r={R} className="gs-fill" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(total / GOAL, 1))} />
    </svg>
  )
  return (
    <Link to="/portal/attendance" className={`gym-status ${open ? 'in' : 'out'}`} title={`${Math.round(Math.min(total / GOAL, 1) * 100)}% of a 1-hour day`}>
      <span className="gs-badge">{ring}<i className={open ? 'live-dot' : 'gs-dot'} /></span>
      <span className="gs-text">
        <b>{open ? "You're IN" : visits.length ? "You're OUT" : 'Not in yet'}</b>
        <small>{open ? `since ${fmtTime(open.punch_time)}` : visits.length ? `${visits.length} visit${visits.length > 1 ? 's' : ''} today` : 'Check in at the desk'}</small>
      </span>
      <span className="gs-timer num">{hms(total)}<small>{open ? 'today · live' : 'today'}</small></span>
    </Link>
  )
}

// Member portal shell. Menu = modules switched on for members (plus this user's overrides).
export default function PortalLayout() {
  const { settings, modules, overrides, profile, canSee } = useApp()
  const [show, setShow] = useState(false)
  const mods = visibleModules(modules, overrides, 'user')
  const unread = useUnread(profile.id, canSee('notifications', 'user'))
  return (
    <div className="shell portal">
      <aside className={`sidebar ${show ? 'show' : ''}`}>
        <div className="brand"><Logo name={settings.gym_name} light small /></div>
        <nav className="nav">
          {mods.map((m) => (
            <NavLink key={m.key} to={PORTAL_LINKS[m.key]} onClick={() => setShow(false)} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <span className="nav-ic"><Icon name={m.icon} size={17} /></span>{m.name}
              {m.key === 'notifications' && unread > 0 && <span className="nav-count" aria-label={`${unread} unread`}>{unread > 99 ? '99+' : unread}</span>}
            </NavLink>
          ))}
        </nav>
        <a className="side-site" href="/" target="_blank" rel="noreferrer"><ExternalLink size={14} />Visit gym website</a>
      </aside>
      {show && <div className="scrim" onClick={() => setShow(false)} />}
      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-toggle" onClick={() => setShow(!show)} aria-label="Menu"><Menu size={18} /></button>
          <Today name={profile.full_name.split(' ')[0]} />
          <div className="grow" />
          {profile.member_id && canSee('attendance', 'user') && <GymStatus memberId={profile.member_id} />}
          <UserMenu portal="user" />
        </header>
        <main className="content"><Outlet /></main>
      </div>
    </div>
  )
}
