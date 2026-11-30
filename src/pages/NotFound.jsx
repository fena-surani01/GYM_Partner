import { Link } from 'react-router-dom'
import { useApp } from '../lib/app'
import { homeFor } from '../lib/access'

// Shown for unknown URLs and for modules switched off for this portal.
export default function NotFound({ text = 'This page does not exist or is switched off for your account.' }) {
  const { profile, modules, overrides } = useApp()
  return (
    <div className="card coming">
      <div className="big-404">404</div>
      <h2>Nothing here</h2>
      <p className="muted" style={{ maxWidth: 420, margin: '8px auto 20px', lineHeight: 1.6 }}>{text}</p>
      <Link to={profile ? homeFor(profile, modules, overrides) : '/'} className="btn primary">Take me home</Link>
    </div>
  )
}
