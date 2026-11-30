import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Flame, Timer, Trophy, CalendarCheck } from 'lucide-react'
import { supabase, q } from '../../lib/supabase'
import { Spinner, EmptyRow } from '../../components/ui'
import { usePortal } from './usePortal'
import Unlinked from './Unlinked'
import { isoDate, nowTime, fmtTime, fmtDate, fmtMinutes, visitMinutes, visitStreak, monthLabel } from '../../lib/calc'

// Member's visits: time in the gym today / this month, calendar with hours per day, and every visit's in → out.
export default function MyAttendance() {
  const today = isoDate()
  const [ym, setYm] = useState(today.slice(0, 7))
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 30000); return () => clearInterval(t) }, []) // live minutes while inside
  const d = usePortal((id) => q(supabase.from('attendance').select('punch_date, punch_time, punch_out, source').eq('member_id', id).order('punch_date', { ascending: false }).order('punch_time', { ascending: false }).limit(2000)))
  if (!d) return <Spinner />
  if (d.unlinked) return <Unlinked />

  const now = nowTime()
  const mins = (v) => visitMinutes(v, today, now)
  // Per day: total minutes and number of visits.
  const byDay = {}
  for (const v of d) {
    const x = (byDay[v.punch_date] ||= { mins: 0, visits: 0 })
    x.mins += mins(v)
    x.visits++
  }
  const [y, m] = ym.split('-').map(Number)
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7 // Monday-first grid
  const cells = [...Array(lead).fill(null), ...Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`)]
  const monthVisits = d.filter((v) => v.punch_date.startsWith(ym))
  const monthMins = monthVisits.reduce((s, v) => s + mins(v), 0)
  const monthDays = Object.keys(byDay).filter((k) => k.startsWith(ym)).length
  const todayMins = byDay[today]?.mins || 0
  const insideNow = d.some((v) => v.punch_date === today && !v.punch_out)
  const shift = (n) => { const t = new Date(y, m - 1 + n, 1); setYm(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`) }

  return (
    <>
      <div className="page-head"><div><span className="kicker">Attendance</span><h1>My visits</h1><p>Time is counted from check-in to check-out at the front desk.</p></div></div>
      <div className="stats">
        <div className="card stat"><div className="stat-ic volt"><Timer size={20} /></div><div><div className="lbl">Time today</div><div className="val">{fmtMinutes(todayMins)}</div><div className="sub">{insideNow ? 'Inside now · still counting' : byDay[today] ? `${byDay[today].visits} visit${byDay[today].visits > 1 ? 's' : ''}` : 'No visit yet today'}</div></div></div>
        <div className="card stat"><div className="stat-ic bg-blue"><CalendarCheck size={20} /></div><div><div className="lbl">{monthLabel(m - 1)} total</div><div className="val">{fmtMinutes(monthMins)}</div><div className="sub">{monthDays} day{monthDays === 1 ? '' : 's'} · avg {fmtMinutes(monthDays ? Math.round(monthMins / monthDays) : 0)}/day</div></div></div>
        <div className="card stat"><div className="stat-ic bg-orange"><Flame size={20} /></div><div><div className="lbl">Current streak</div><div className="val">{visitStreak(Object.keys(byDay), today)} days</div></div></div>
        <div className="card stat"><div className="stat-ic bg-green"><Trophy size={20} /></div><div><div className="lbl">Longest session</div><div className="val">{fmtMinutes(Math.max(0, ...d.map(mins)))}</div></div></div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>{monthLabel(m - 1)} {y} · {fmtMinutes(monthMins)} in the gym</h3>
          <div className="row">
            <button className="act" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft size={18} /></button>
            <button className="act" onClick={() => shift(1)} disabled={ym >= today.slice(0, 7)} aria-label="Next month"><ChevronRight size={18} /></button>
          </div>
        </div>
        <div className="card-body">
          <div className="cal">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((w) => <div key={w} className="cal-head">{w}</div>)}
            {cells.map((c, i) => c === null ? <div key={i} /> : (
              <div key={c} className={`cal-day ${byDay[c] ? 'hit' : ''} ${c === today ? 'today' : ''} ${c > today ? 'future' : ''}`}
                title={byDay[c] ? `${byDay[c].visits} visit(s), ${fmtMinutes(byDay[c].mins)}` : ''}>
                <span>{Number(c.slice(8))}</span>{byDay[c] && <small>{fmtMinutes(byDay[c].mins)}</small>}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-head"><h3>Visits in {monthLabel(m - 1)}</h3><span className="muted" style={{ fontSize: 13 }}>{monthVisits.length} visits</span></div>
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Date</th><th>In</th><th>Out</th><th className="right">Time in gym</th></tr></thead>
            <tbody>
              {monthVisits.length === 0 ? <EmptyRow cols={4} text="No visits this month" /> : monthVisits.map((v, i) => (
                <tr key={i}>
                  <td>{fmtDate(v.punch_date)}</td>
                  <td><span className="badge blue">{fmtTime(v.punch_time)}</span></td>
                  <td>{v.punch_out ? <span className="badge gray">{fmtTime(v.punch_out)}</span> : v.punch_date === today ? <span className="badge green">Inside now</span> : <span className="faint">Not checked out</span>}</td>
                  <td className="right num"><b>{v.punch_out || v.punch_date === today ? fmtMinutes(mins(v)) : '—'}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
