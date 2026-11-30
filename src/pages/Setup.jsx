import { Database } from 'lucide-react'
import { supabase } from '../lib/supabase'

// Shown when .env is missing Supabase keys.
export default function Setup() {
  return (
    <div className="auth-page full">
      <div className="card" style={{ maxWidth: 560, padding: 28 }}>
        <div className="stat-ic bg-orange" style={{ marginBottom: 14 }}><Database size={22} /></div>
        <h2 style={{ marginBottom: 8 }}>Connect Supabase</h2>
        <p className="muted" style={{ lineHeight: 1.6 }}>
          Create a <code>.env</code> file in the <code>gym-app</code> folder with your project keys, then restart <code>npm run dev</code>:
        </p>
        <pre className="summary-box" style={{ overflowX: 'auto' }}>{`VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key`}</pre>
        <p className="muted">Then run <code>supabase/schema.sql</code> in the Supabase SQL Editor.</p>
      </div>
    </div>
  )
}

// Signed in, but the database is missing the newest tables.
export function SetupNeeded({ error }) {
  return (
    <div className="auth-page full">
      <div className="auth-card" style={{ maxWidth: 560 }}>
        <div className="stat-ic bg-amber"><Database size={22} /></div>
        <h1 className="display" style={{ fontSize: 30 }}>Database update needed</h1>
        <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>
          Run <code>supabase/003_portals.sql</code> once in Supabase → SQL Editor → New query → Run, then reload this page.
        </p>
        {error && <div className="alert amber" style={{ wordBreak: 'break-word' }}>{error}</div>}
        <div className="row">
          <button className="btn primary" onClick={() => window.location.reload()}>Reload</button>
          <button className="btn ghost" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </div>
    </div>
  )
}
