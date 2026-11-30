import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Check, Phone, Mail, MapPin, Clock, Star, Menu, X, Zap, LogIn } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Icon } from '../components/icons'
import Logo from '../components/Logo'
import { inr } from '../lib/calc'

// Shown only if landing_sections can't be read (003_portals.sql not run yet). Same text as its seed rows.
const FALLBACK = [
  { key: 'hero', title: 'Built for the ones who show up.', subtitle: 'Strength, swimming, yoga and more under one roof. Real coaches, honest plans, zero excuses.', content: { badge: 'Open daily · 5 AM – 11 PM', button_text: 'Visit us', button_link: '#contact' } },
  { key: 'features', title: 'Everything you need to train', subtitle: 'One membership, every kind of workout.', content: { items: [
    { icon: 'Dumbbell', title: 'Strength floor', text: 'Racks, platforms and free weights up to 50 kg dumbbells.' },
    { icon: 'Waves', title: 'Swimming pool', text: 'Temperature-controlled lanes with certified lifeguards.' },
    { icon: 'HeartPulse', title: 'Cardio zone', text: 'Treadmills, rowers and bikes with heart-rate tracking.' },
    { icon: 'Users', title: 'Group classes', text: 'Zumba, yoga and HIIT sessions every morning and evening.' }] } },
  { key: 'contact', title: 'Come say hi', subtitle: 'Drop in for a free trial session.', content: {} },
]

const durationText = (d) => (d % 365 === 0 ? `${d / 365} year${d > 365 ? 's' : ''}` : d % 30 === 0 ? `${d / 30} month${d > 30 ? 's' : ''}` : `${d} days`)

// Public website. Everything shown comes from landing_sections + packages, managed in Admin → Landing Page.
export default function Landing() {
  const { settings, session, canSee } = useApp()
  const [sections, setSections] = useState(null)
  const [plans, setPlans] = useState([])
  const [menu, setMenu] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [progress, setProgress] = useState(0)
  const [unrolled, setUnrolled] = useState(false) // footer poster opens once it scrolls into view
  const showPlans = canSee('plans', 'landing')

  useEffect(() => {
    q(supabase.from('landing_sections').select('*').eq('is_visible', true).order('sort_order')).then(setSections).catch(() => setSections(FALLBACK))
  }, [])
  useEffect(() => {
    if (!showPlans) return setPlans([])
    q(supabase.from('packages').select('*').eq('active', true).eq('show_on_landing', true).order('price')).then(setPlans).catch(() => setPlans([]))
  }, [showPlans])

  // Floating nav after the first bit of scrolling + brass progress bar.
  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight
      setScrolled(window.scrollY > 30)
      setProgress(max > 0 ? window.scrollY / max : 0)
      const poster = document.querySelector('.poster-roll')
      if (poster && poster.getBoundingClientRect().top < window.innerHeight * 0.85) setUnrolled(true)
    }
    const first = setTimeout(onScroll, 400) // also opens it if it is already on screen (after content loads)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { clearTimeout(first); window.removeEventListener('scroll', onScroll) }
  }, [])

  // Slow, eased scrolling for in-page links (#plans, #join, #top …). Native smooth scroll is too fast and can't be tuned.
  useEffect(() => {
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) // easeInOutCubic
    let frame
    const onClick = (e) => {
      const a = e.target.closest('a[href^="#"]')
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey) return
      const id = a.getAttribute('href').slice(1)
      const el = id === 'top' ? document.body : document.getElementById(id)
      if (!el) return
      e.preventDefault()
      const start = window.scrollY
      const end = id === 'top' ? 0 : Math.max(el.getBoundingClientRect().top + start - 90, 0) // 90 = space for the fixed navbar
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return window.scrollTo({ top: end, behavior: 'instant' })
      const dur = Math.min(1600, Math.max(900, Math.abs(end - start) * 0.45))
      const t0 = performance.now()
      cancelAnimationFrame(frame)
      const step = (now) => {
        const t = Math.min((now - t0) / dur, 1)
        window.scrollTo({ top: start + (end - start) * ease(t), behavior: 'instant' })
        if (t < 1) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
      history.replaceState(null, '', `#${id}`)
    }
    document.addEventListener('click', onClick)
    return () => { document.removeEventListener('click', onClick); cancelAnimationFrame(frame) }
  }, [])

  // Sections and cards fade up as they scroll into view (staggered within each group).
  useEffect(() => {
    if (!sections) return
    const els = document.querySelectorAll('.site-sec .sec-head, .feat, .plan-card, .about > *, .contact-card, .foot-grid > div')
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) }
    }), { threshold: 0.12 })
    els.forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight) return // already on screen: never hide it
      el.classList.add('reveal')
      el.style.transitionDelay = `${[...el.parentElement.children].indexOf(el) * 70}ms`
      io.observe(el)
    })
    // Cards tilt toward the pointer (soft 3D), reset on leave.
    const cards = [...document.querySelectorAll('.feat, .plan-card')]
    const move = (e) => {
      const el = e.currentTarget, r = el.getBoundingClientRect()
      el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 8}deg`)
      el.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 8}deg`)
    }
    const leave = (e) => { e.currentTarget.style.setProperty('--rx', '0deg'); e.currentTarget.style.setProperty('--ry', '0deg') }
    cards.forEach((c) => { c.addEventListener('mousemove', move); c.addEventListener('mouseleave', leave) })
    return () => {
      io.disconnect()
      cards.forEach((c) => { c.removeEventListener('mousemove', move); c.removeEventListener('mouseleave', leave) })
    }
  }, [sections, plans])

  if (!sections) return <div className="site-loading"><Logo name={settings.gym_name} /></div>
  const list = sections.filter((s) => s.key !== 'plans' || (showPlans && plans.length))
  const activities = [...new Set(plans.map((p) => p.activity))]
  const ticker = activities.length ? activities : ['Strength', 'Cardio', 'Swimming', 'Yoga', 'HIIT', 'Zumba']
  const anchors = list.filter((s) => s.key !== 'hero')
  const navLabel = { features: 'Training', plans: 'Plans', about: 'About', contact: 'Contact' }
  const contact = sections.find((s) => s.key === 'contact')?.content || {}
  // Footer call-to-action: editable in Admin → Landing Page → Contact.
  const cta = {
    kicker: contact.cta_kicker || 'Join now', title: contact.cta_title || 'Your first session is', highlight: contact.cta_highlight || 'on us.',
    button: contact.cta_button || 'Call now', phone: contact.cta_phone || contact.phone || '+91 98765 43210',
  }

  return (
    <div className="site" id="top">
      <div className="scroll-bar" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />
      <header className={`site-nav ${scrolled ? 'scrolled' : ''}`}>
        <a href="#top" className="site-logo"><Logo name={settings.gym_name} light={scrolled} /></a>
        <nav className={menu ? 'open' : ''}>
          {anchors.map((s) => <a key={s.key} href={`#${s.key}`} onClick={() => setMenu(false)}>{navLabel[s.key]}</a>)}
        </nav>
        <div className="row" style={{ gap: 10 }}>
          <Link to={session ? '/' : '/login'} className="nav-login"><LogIn size={16} />{session ? 'My account' : 'Member login'}</Link>
          <a href="#join" className="acct">
            <span className="acct-ic"><Zap size={16} /></span>
            <span className="acct-txt"><small>{cta.highlight.replace(/\.$/, '') === 'on us' ? 'First session free' : 'Start today'}</small><b>Join now</b></span>
            <ArrowUpRight size={15} className="acct-arrow" />
          </a>
          <button className="icon-btn site-burger" onClick={() => setMenu(!menu)} aria-label="Menu">{menu ? <X size={18} /> : <Menu size={18} />}</button>
        </div>
      </header>

      {list.map((s) => {
        if (s.key === 'hero') return <Hero key="hero" s={s} ticker={ticker} />
        if (s.key === 'features') return <Features key="features" s={s} />
        if (s.key === 'plans') return <Plans key="plans" s={s} plans={plans} />
        if (s.key === 'about') return <About key="about" s={s} />
        if (s.key === 'contact') return <Contact key="contact" s={s} />
        return null
      })}

      <footer className="gym-foot">
        <div className={`poster-roll ${unrolled ? 'open' : ''}`} id="join">
        <div className="foot-cta">
          <div>
            <span className="kicker light">{cta.kicker}</span>
            <h2 className="display">{cta.title} {cta.highlight && <span className="stamp">{cta.highlight}</span>}</h2>
          </div>
          <a href={`tel:${cta.phone.replace(/[^\d+]/g, '')}`} className="call-btn">
            <span className="call-ic" aria-hidden="true"><Phone size={22} /><i className="wave w1" /><i className="wave w2" /></span>
            <span className="call-txt"><small>{cta.button}</small><b>{cta.phone}</b></span>
          </a>
        </div>
        <i className="rail" aria-hidden="true" />
        </div>
        <div className="foot-grid">
          <div>
            <Logo name={settings.gym_name} light />
            <p>Strength, cardio, swimming and classes under one roof. Real coaches. Zero excuses.</p>
            {contact.hours && <p className="foot-hours"><Clock size={15} />{contact.hours}</p>}
          </div>
          <div>
            <h4>Explore</h4>
            {anchors.map((s) => <a key={s.key} href={`#${s.key}`}>{navLabel[s.key]}</a>)}
          </div>
          <div>
            <h4>Visit</h4>
            {contact.address && <span><MapPin size={14} />{contact.address}</span>}
            {contact.phone && <a href={`tel:${contact.phone.replace(/\s/g, '')}`}><Phone size={14} />{contact.phone}</a>}
            {contact.email && <a href={`mailto:${contact.email}`}><Mail size={14} />{contact.email}</a>}
          </div>
          <div>
            <h4>Members</h4>
            <Link to="/login">Member login</Link>
            <Link to="/forgot-password">Forgot password</Link>
            {session && <Link to="/">My account</Link>}
          </div>
        </div>
        <div className="foot-big" aria-hidden="true"><span>TRAIN HARD</span><span>STAY STRONG</span><span>SHOW UP</span></div>
        <div className="foot-bottom">
          <span>© {new Date().getFullYear()} {settings.gym_name}. Built for the ones who show up.</span>

        </div>
      </footer>
      {/* Back to top: a kettlebell that fills with brass as you scroll, and swings on hover. */}
      <a href="#top" className={`kb-top ${progress > 0.12 ? 'show' : ''}`} aria-label="Back to top">
        <svg viewBox="0 0 64 76" aria-hidden="true">
          <defs><clipPath id="kb-body"><circle cx="32" cy="48" r="24" /></clipPath></defs>
          <path d="M13 40 C6 2, 58 2, 51 40" className="kb-handle" /><path d="M20 14 H44" className="kb-grip" />
          <circle cx="32" cy="48" r="24" className="kb-shell" />
          <rect x="6" width="52" y={72 - 48 * progress} height={48 * progress} clipPath="url(#kb-body)" className="kb-fill" />
          <circle cx="32" cy="48" r="24" className="kb-ring" />
          <path d="M32 58 V40 M25 46 L32 39 L39 46" className="kb-arrow" />
        </svg>
        <span className="kb-tip">Back to top · {Math.round(progress * 100)}%</span>
      </a>
    </div>
  )
}

// Last word of the title gets the highlight stroke.
function Headline({ text, as: Tag = 'h2' }) {
  const words = text.trim().split(' ')
  const last = words.pop()
  return <Tag className="display">{words.join(' ')} <span className="hl">{last}</span></Tag>
}

function Hero({ s, ticker }) {
  const c = s.content
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          {c.badge && <span className="hero-badge"><i />{c.badge}</span>}
          <Headline text={s.title} as="h1" />
          <p>{s.subtitle}</p>
          <div className="row wrap" style={{ gap: 12 }}>
            {c.button_text && <a href={c.button_link || '#plans'} className="btn primary lg">{c.button_text}<ArrowUpRight size={18} /></a>}
            <Link to="/login" className="btn outline-light lg">Member login</Link>
          </div>
        </div>
        <div className="hero-art">
          {c.image_url ? <img src={c.image_url} alt="" /> : <HeroArt />}
        </div>
      </section>
      <div className="ticker" aria-hidden="true">
        <div className="ticker-track">
          {[...ticker, ...ticker, ...ticker, ...ticker].map((t, i) => <span key={i}>{t}<b>✺</b></span>)}
        </div>
      </div>
    </>
  )
}

// Built-in artwork when no hero image is uploaded: a loaded barbell plate stack.
function HeroArt() {
  return (
    <svg viewBox="0 0 420 420" className="hero-svg" aria-hidden="true">
      <circle cx="210" cy="210" r="196" fill="none" stroke="#2a4638" strokeWidth="2" strokeDasharray="4 10" />
      <circle cx="210" cy="210" r="150" fill="#c9a24b" />
      <circle cx="210" cy="210" r="112" fill="#12291f" />
      <circle cx="210" cy="210" r="96" fill="none" stroke="#c9a24b" strokeWidth="2" opacity=".35" />
      <circle cx="210" cy="210" r="28" fill="#f7f3ea" />
      <circle cx="210" cy="210" r="12" fill="#12291f" />
      <text x="210" y="150" textAnchor="middle" fill="#c9a24b" fontFamily="Anton, sans-serif" fontSize="30" letterSpacing="4">20 KG</text>
      <text x="210" y="290" textAnchor="middle" fill="#f7f3ea" fontFamily="Anton, sans-serif" fontSize="16" letterSpacing="6" opacity=".7">NO EXCUSES</text>
      <rect x="300" y="40" width="96" height="40" rx="20" fill="#c8613f" />
      <text x="348" y="66" textAnchor="middle" fill="#12291f" fontFamily="Manrope, sans-serif" fontWeight="800" fontSize="14">DAY 01</text>
      <rect x="18" y="330" width="128" height="44" rx="22" fill="#f7f3ea" />
      <text x="82" y="358" textAnchor="middle" fill="#12291f" fontFamily="Manrope, sans-serif" fontWeight="800" fontSize="14">+1 REP ↑</text>
    </svg>
  )
}

function Features({ s }) {
  return (
    <section className="site-sec" id="features">
      <div className="sec-head"><span className="kicker">Training</span><Headline text={s.title} />{s.subtitle && <p>{s.subtitle}</p>}</div>
      <div className="feat-grid">
        {(s.content.items || []).map((it, i) => (
          <div className="feat" key={i}>
            <span className="feat-no">{String(i + 1).padStart(2, '0')}</span>
            <span className="feat-ic"><Icon name={it.icon} size={22} /></span>
            <h3>{it.title}</h3>
            <p>{it.text}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

function Plans({ s, plans }) {
  return (
    <section className="site-sec plans-sec" id="plans">
      <div className="sec-head"><span className="kicker">Membership</span><Headline text={s.title} />{s.subtitle && <p>{s.subtitle}</p>}</div>
      <div className="plan-grid">
        {plans.map((p) => (
          <div key={p.id} className={`plan-card ${p.is_highlight ? 'hot' : ''}`}>
            {p.is_highlight && <span className="plan-flag"><Star size={12} />Most popular</span>}
            <span className="plan-act">{p.activity}{p.plan_type === 'pt' ? ' · Personal training' : ''}</span>
            <div className="plan-name">{p.name}</div>
            <div className="plan-price">{inr(p.price)}<small>/ {durationText(p.duration_days)}</small></div>
            <ul>{(p.features || []).map((f) => <li key={f}><Check size={15} />{f}</li>)}</ul>
            <a href="#contact" className={`btn block ${p.is_highlight ? 'primary' : ''}`}>Join now</a>
          </div>
        ))}
      </div>
    </section>
  )
}

function About({ s }) {
  const c = s.content
  return (
    <section className="site-sec about" id="about">
      <div className="about-media">
        {c.image_url ? <img src={c.image_url} alt="" /> : (
          <div className="about-art">
            <svg className="art-badge" viewBox="0 0 120 120" aria-hidden="true">
              <defs><path id="art-circle" d="M60,60 m-46,0 a46,46 0 1,1 92,0 a46,46 0 1,1 -92,0" /></defs>
              <text><textPath href="#art-circle">TRAIN HARD • STAY STRONG • SHOW UP • </textPath></text>
              <circle cx="60" cy="60" r="20" />
              <path d="M48 60h24M46 54v12M74 54v12" />
            </svg>
            <span className="art-no">01 — daily ritual</span>
            <span className="w w1">Sweat</span>
            <span className="w w2">Lift</span>
            <span className="w w3">Repeat</span>
            <span className="art-foot">No shortcuts · Just reps</span>
          </div>
        )}
      </div>
      <div>
        <span className="kicker">About us</span>
        <Headline text={s.title} />
        {s.subtitle && <p className="lead">{s.subtitle}</p>}
        <p className="about-text">{c.text}</p>
        <div className="about-stats">
          {(c.stats || []).map((st, i) => <div key={i}><b>{st.value}</b><span>{st.label}</span></div>)}
        </div>
      </div>
    </section>
  )
}

function Contact({ s }) {
  const c = s.content
  return (
    <section className="site-sec" id="contact">
      <div className="contact-card">
        <div>
          <span className="kicker light">Visit</span>
          <Headline text={s.title} />
          {s.subtitle && <p>{s.subtitle}</p>}
          {c.map_link && <a className="btn primary lg" href={c.map_link} target="_blank" rel="noreferrer">Get directions<ArrowUpRight size={18} /></a>}
        </div>
        <ul className="contact-list">
          {c.phone && <li><Phone size={18} /><a href={`tel:${c.phone.replace(/\s/g, '')}`}>{c.phone}</a></li>}
          {c.email && <li><Mail size={18} /><a href={`mailto:${c.email}`}>{c.email}</a></li>}
          {c.address && <li><MapPin size={18} /><span>{c.address}</span></li>}
          {c.hours && <li><Clock size={18} /><span>{c.hours}</span></li>}
        </ul>
      </div>
    </section>
  )
}
