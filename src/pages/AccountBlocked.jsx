import { ShieldAlert } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function AccountBlocked({ reason }) {
  return (
    <div className="auth-page full">
      <div className="auth-card" style={{ textAlign: 'center', alignItems: 'center' }}>
        <div className="stat-ic bg-red"><ShieldAlert size={26} /></div>
        <h1 className="display" style={{ fontSize: 30 }}>{reason === 'inactive' ? 'Account deactivated' : 'Account not set up'}</h1>
        <p className="muted" style={{ lineHeight: 1.6, margin: 0 }}>
          {reason === 'inactive'
            ? 'Your account has been deactivated. Please contact the gym admin.'
            : 'This login has no user profile yet. Please ask the gym admin to create your account.'}
        </p>
        <button className="btn primary" onClick={() => supabase.auth.signOut()}>Back to login</button>
      </div>
    </div>
  )
}
