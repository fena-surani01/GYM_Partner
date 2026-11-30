import { useApp } from '../lib/app'

// Gym logo + name. Uses the logo uploaded in Gym Settings; falls back to the built-in brass "pulse" mark.
export default function Logo({ name = 'Gym', light, small, src: override }) {
  const saved = useApp()?.settings?.logo_url
  const src = override === undefined ? saved : override // override: unsaved preview in Gym Settings
  const size = small ? 30 : 36
  return (
    <span className={`logo ${light ? 'light' : ''} ${small ? 'small' : ''}`}>
      {src ? <img src={src} alt="" width={size} height={size} className="logo-img" /> : (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <rect width="40" height="40" rx="11" fill="#c9a24b" />
          <path d="M7 22h6l3-8 5 14 3-7h9" fill="none" stroke="#12291f" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      <span className="logo-name">{name}</span>
    </span>
  )
}
