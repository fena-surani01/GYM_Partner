import { useEffect, useState } from 'react'
import { Printer, Salad } from 'lucide-react'
import { supabase, q } from '../../lib/supabase'
import { Spinner } from '../../components/ui'
import DietSheet, { FoodMark, printSheet } from '../../components/DietSheet'
import { usePortal } from './usePortal'
import { GOALS } from '../../lib/diet'
import { fmtDate } from '../../lib/calc'

// The member's current diet plan (with the next meal highlighted) and their past plans.
export default function MyDiet() {
  const d = usePortal(async (id) => ({
    plans: await q(supabase.from('member_diets').select('*').eq('member_id', id).order('created_at', { ascending: false })),
  }))
  const [open, setOpen] = useState(null)
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 60000); return () => clearInterval(t) }, []) // moves "Up next" along

  if (!d) return <Spinner />
  const plans = d.plans || []
  const current = plans.find((p) => p.status === 'active')
  const shown = plans.find((p) => p.id === open) || current
  const past = plans.filter((p) => p !== current)

  return (
    <>
      <div className="page-head">
        <div><span className="kicker">Diet</span><h1>My diet plan</h1><p>{current ? `From ${fmtDate(current.start_date)}${current.review_date ? ` · review on ${fmtDate(current.review_date)}` : ''}` : 'Your coach has not assigned a diet plan yet.'}</p></div>
        {shown && <button className="btn primary" onClick={printSheet}><Printer size={16} />Print / PDF</button>}
      </div>
      {!shown ? (
        <div className="card empty"><Salad size={34} /><div>No diet plan yet. Ask your coach at the gym to set one up for you.</div></div>
      ) : (
        <div className="stack">
          {shown !== current && <div className="alert amber">You are looking at an old plan. <button className="link" onClick={() => setOpen(null)}>&nbsp;Back to my current plan</button></div>}
          <DietSheet plan={shown} live={shown === current} />
          {past.length > 0 && (
            <div className="card">
              <div className="card-head"><h3>Past plans</h3></div>
              {past.map((p) => (
                <button key={p.id} className="list-row" style={{ width: '100%', border: 0, background: 'none', cursor: 'pointer', textAlign: 'left' }} onClick={() => setOpen(p.id)}>
                  <FoodMark type={p.food_type} />
                  <div className="grow"><b>{p.name}</b><div className="muted" style={{ fontSize: 12 }}>{GOALS[p.goal]?.label} · {p.calories} kcal</div></div>
                  <span className="faint" style={{ fontSize: 12 }}>{fmtDate(p.start_date)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  )
}
