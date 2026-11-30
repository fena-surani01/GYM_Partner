import { Link2Off } from 'lucide-react'

export default function Unlinked() {
  return (
    <div className="card coming">
      <div className="stat-ic bg-amber" style={{ margin: '0 auto 16px' }}><Link2Off size={26} /></div>
      <h2>Account not linked yet</h2>
      <p className="muted" style={{ maxWidth: 420, margin: '8px auto 0', lineHeight: 1.6 }}>
        Your login isn't connected to a gym membership yet. Ask the front desk to link your account, then sign in again.
      </p>
    </div>
  )
}
