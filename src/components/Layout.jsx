import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ChevronDown, Bell, Menu, LogOut, KeyRound, ArrowUpRight, Globe, PenLine, Fingerprint, Megaphone } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp } from '../lib/app'
import { visibleModules, ADMIN_LINKS, SETTINGS_TOOLS } from '../lib/access'
import { Avatar } from './ui'
import Logo from './Logo'
import { Icon } from './icons'
import { ATTENDANCE_EVENT } from '../lib/checkin'
import { addDays, isoDate, fmtDate, fmtTime, nowTime, stayLength, daysBetween, greeting } from '../lib/calc'

export const ModuleIcon = ({ name, size = 17 }) => <span className="nav-ic"><Icon name={name} size={size} /></span>

// Sidebar is built from the modules table (order + on/off); each module's sub-pages come from ADMIN_LINKS.
// Dashboard opens from the logo; announcements from the bell. Neither repeats in the menu.
const IN_TOPBAR = ['dashboard', 'notifications']
// Menu section headings; items keep the order from the modules table.
const SECTION = { reports: 'Overview', attendance: 'Overview', invoices: 'Business', plans: 'Business', staff: 'Business', members: 'Business', diet: 'Business' }
const sectionOf = (m) => SECTION[m.key] || 'Admin'

function Sidebar({ show, onNavigate }) {
  const { settings, modules, overrides, canSee } = useApp()
  const loc = useLocation()
  const here = loc.pathname + loc.search
  const isOn = (to) => {
    if (to.includes('?')) return here === to
    if (to === '/admin/invoices') return loc.pathname === to && !loc.search.includes('sale=1')
    return loc.pathname === to || loc.pathname.startsWith(to + '/')
  }
  const mods = visibleModules(modules, overrides, 'admin')
  const [open, setOpen] = useState(() => mods.find((m) => ADMIN_LINKS[m.key].some((c) => isOn(c.to)))?.key)
  const items = mods.filter((m) => !IN_TOPBAR.includes(m.key))
    .flatMap((m) => (m.key === 'settings' ? [...SETTINGS_TOOLS.map((t) => ({ ...t, tool: true })), m] : [m]))

  const navItem = (m) => {
    if (m.tool) {
      return (
        <NavLink to={m.to} onClick={onNavigate} className={() => `nav-item ${isOn(m.to) ? 'active' : ''}`}>
          <ModuleIcon name={m.icon} />{m.text}
        </NavLink>
      )
    }
    const links = ADMIN_LINKS[m.key]
    if (links.length === 1) {
      return (
        <NavLink to={links[0].to} onClick={onNavigate} className={() => `nav-item ${isOn(links[0].to) ? 'active' : ''}`}>
          <ModuleIcon name={m.icon} />{m.name}
        </NavLink>
      )
    }
    const active = links.some((c) => isOn(c.to))
    const isOpen = open === m.key
    return (
      <>
        <button className={`nav-item ${isOpen ? 'open' : ''} ${active ? 'has-active' : ''}`} onClick={() => setOpen(isOpen ? null : m.key)}>
          <ModuleIcon name={m.icon} />{m.name}<ChevronDown size={15} className="chev" />
        </button>
        {isOpen && (
          <div className="nav-sub">
            {links.map((c) => (
              <NavLink key={c.to} to={c.to} onClick={onNavigate} className={() => `nav-item ${isOn(c.to) ? 'active' : ''}`}>{c.text}</NavLink>
            ))}
          </div>
        )}
      </>
    )
  }

  return (
    <aside className={`sidebar ${show ? 'show' : ''}`}>
      <Link to="/admin/dashboard" onClick={onNavigate} className={`brand ${isOn('/admin/dashboard') ? 'on' : ''}`} title="Dashboard">
        <Logo name={settings.gym_name} light small />
      </Link>
      <nav className="nav">
        {items.map((m, i) => (
          <div key={m.key || m.to}>
            {(i === 0 || sectionOf(items[i - 1]) !== sectionOf(m)) && <div className="nav-label">{sectionOf(m)}</div>}
            {navItem(m)}
          </div>
        ))}
      </nav>
      {canSee('settings', 'admin') && (
        <div className={`site-card ${isOn('/admin/landing') ? 'on' : ''}`}>
          <div className="row" style={{ gap: 10 }}>
            <span className="site-card-ic"><Globe size={18} /></span>
            <div><b>Your website</b><small>Public landing page</small></div>
          </div>
          <div className="site-card-actions">
            <Link to="/admin/landing" onClick={onNavigate}><PenLine size={14} />Edit</Link>
            <a href="/" target="_blank" rel="noreferrer">Visit<ArrowUpRight size={14} /></a>
          </div>
        </div>
      )}
    </aside>
  )
}

export function useClickAway(ref, onAway) {
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && onAway()
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [ref, onAway])
}

// Calendar tile + greeting + live clock (admin and member portal).
export function Today({ name }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="tb-today">
      <div className="tb-tile" aria-hidden="true">
        <b>{now.getDate()}</b>
        <span>{now.toLocaleDateString('en-IN', { month: 'short' })}</span>
      </div>
      <div className="tb-hello">
        <b>{greeting(now, name)}</b>
        <span className="num">
          {now.toLocaleDateString('en-IN', { weekday: 'long' })} · {now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }).toUpperCase()}
        </span>
      </div>
    </div>
  )
}

// Live occupancy: how many members are inside right now, with their faces. Updates on IN/OUT and every minute.
function CheckinsToday() {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    const load = () => supabase.from('attendance').select('punch_time, punch_out, members(id, member_no, full_name, photo_url)').eq('punch_date', isoDate())
      .then(({ data }) => data && setRows(data))
    load()
    const t = setInterval(load, 60000)
    window.addEventListener(ATTENDANCE_EVENT, load) // instant update after IN / OUT / remove
    return () => { clearInterval(t); window.removeEventListener(ATTENDANCE_EVENT, load) }
  }, [])
  const inside = (rows || []).filter((r) => !r.punch_out && r.members).sort((a, b) => (a.punch_time < b.punch_time ? 1 : -1))
  const now = nowTime()
  return (
    <div className="occ-wrap">
    <Link to="/admin/attendance" className="occ" aria-label={`${inside.length} members in the gym`}>
      <span className="occ-live"><i />Live</span>
      <b className="occ-n num">{rows ? inside.length : '–'}</b>
      <span className="occ-lbl">In the<br />gym</span>
      {inside.length > 0 && (
        <span className="occ-faces">
          {inside.slice(0, 3).map((r, i) => <Avatar key={i} name={r.members.full_name} src={r.members.photo_url} size="sm" />)}
          {inside.length > 3 && <span className="occ-more">+{Math.min(inside.length - 3, 99)}</span>}
        </span>
      )}
    </Link>
      {/* Hover / keyboard-focus list of everyone inside (scrolls when long). */}
      <div className="occ-pop" role="dialog" aria-label="Members in the gym">
        <div className="occ-pop-card">
          <div className="occ-pop-head"><b>In the gym now</b><span>{inside.length} inside · {rows?.length ?? 0} visits today</span></div>
          {inside.length === 0 ? <div className="dd-empty">Nobody is inside right now.</div> : (
            <div className="occ-list">
              {inside.map((r, i) => (
                <Link key={i} to={`/admin/members/${r.members.id}`} className="dd-item">
                  <Avatar name={r.members.full_name} src={r.members.photo_url} size="sm" />
                  <div className="grow"><b style={{ fontWeight: 700 }}>{r.members.full_name}</b><div className="muted" style={{ fontSize: 12 }}>#{r.members.member_no} · in since {fmtTime(r.punch_time)}</div></div>
                  <span className="badge green">{stayLength(r.punch_time, now)}</span>
                </Link>
              ))}
            </div>
          )}
          <Link to="/admin/attendance" className="occ-pop-foot">Open live attendance →</Link>
        </div>
      </div>
    </div>
  )
}

// Renewal alerts are worked out live, not stored, so "seen" is kept per browser.
const SEEN_KEY = 'seen-renewals'
const seenKey = (m) => `${m.id}:${m.end_date}`
const readSeen = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')) } catch { return new Set() } }

function Notifications() {
  const { settings, canSee } = useApp()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState([])
  const [seen, setSeen] = useState(readSeen)
  const box = useRef(null)
  useClickAway(box, () => setOpen(false))
  const unseen = rows.filter((m) => !seen.has(seenKey(m))).length
  const toggle = () => {
    if (!open) { // opening the bell marks today's renewals as seen; a new one (or a renewed date) counts again
      const s = new Set(rows.map(seenKey))
      try { localStorage.setItem(SEEN_KEY, JSON.stringify([...s])) } catch { /* private mode: count just won't persist */ }
      setSeen(s)
    }
    setOpen(!open)
  }

  useEffect(() => {
    const today = isoDate()
    q(supabase.from('member_status').select('id, full_name, phone, photo_url, end_date, package_name')
      .eq('status', 'active').gte('end_date', today).lte('end_date', addDays(today, settings.expiring_days))
      .order('end_date').limit(30))
      .then(setRows).catch(() => setRows([]))
  }, [settings.expiring_days])

  return (
    <div style={{ position: 'relative' }} ref={box}>
      <button className="icon-btn" onClick={toggle} aria-label="Notifications">
        <Bell size={18} />{unseen > 0 && <span className="dot">{unseen}</span>}
      </button>
      {open && (
        <div className="dropdown right-al" style={{ right: 0 }}>
          {canSee('notifications', 'admin') && (
            <button className="dd-item" onClick={() => { setOpen(false); nav('/admin/notifications') }}>
              <span className="stat-ic volt" style={{ width: 32, height: 32 }}><Megaphone size={15} /></span>
              <div className="grow"><b style={{ fontWeight: 700 }}>Announcements</b><div className="muted" style={{ fontSize: 12 }}>Post updates to members</div></div>
            </button>
          )}
          <div className="dd-head">Renewals due soon</div>
          {rows.length === 0 ? <div className="dd-empty">No membership expires in the next {settings.expiring_days} days.</div> : rows.map((m) => {
            const d = daysBetween(isoDate(), m.end_date)
            return (
              <button key={m.id} className="dd-item" onClick={() => { setOpen(false); nav(`/admin/members/${m.id}`) }}>
                <Avatar name={m.full_name} src={m.photo_url} size="sm" />
                <div className="grow">
                  <b style={{ fontWeight: 600 }}>{m.full_name}</b>
                  <div className="muted" style={{ fontSize: 12 }}>{m.package_name} · {fmtDate(m.end_date)}</div>
                </div>
                <span className="badge amber">{d === 0 ? 'Today' : `${d}d`}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function UserMenu({ portal }) {
  const { profile } = useApp()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  useClickAway(box, () => setOpen(false))
  return (
    <div style={{ position: 'relative' }} ref={box}>
      <button className="user-chip" onClick={() => setOpen(!open)}>
        <Avatar name={profile.full_name} size="sm" />
        <span className="who" style={{ textAlign: 'left' }}><b>{profile.full_name}</b><small>{portal === 'admin' ? 'Admin' : 'Member'} · @{profile.username}</small></span>
        <ChevronDown size={15} className="muted" />
      </button>
      {open && (
        <div className="dropdown right-al" style={{ right: 0, width: 230 }}>
          <div className="dd-head" style={{ textTransform: 'none', letterSpacing: 0 }}>{profile.email}</div>
          <button className="dd-item" onClick={() => { setOpen(false); nav('/change-password') }}><KeyRound size={16} /> Change password</button>
          <button className="dd-item" onClick={() => supabase.auth.signOut()}><LogOut size={16} /> Sign out</button>
        </div>
      )}
    </div>
  )
}

export default function Layout() {
  const { canSee, profile } = useApp()
  const [showSide, setShowSide] = useState(false)
  return (
    <div className="shell">
      <Sidebar show={showSide} onNavigate={() => setShowSide(false)} />
      {showSide && <div className="scrim" onClick={() => setShowSide(false)} />}
      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-toggle" onClick={() => setShowSide(!showSide)} aria-label="Menu"><Menu size={18} /></button>
          <Today name={profile.full_name.split(' ')[0]} />
          <div className="grow" />
          {canSee('attendance', 'admin') && <CheckinsToday />}
          {(canSee('members', 'admin') || canSee('notifications', 'admin')) && <Notifications />}
          <UserMenu portal="admin" />
        </header>
        <main className="content"><Outlet /></main>
      </div>
    </div>
  )
}
