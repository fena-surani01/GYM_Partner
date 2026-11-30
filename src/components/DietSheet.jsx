import { Flame, Droplets, Clock, MessageSquareQuote, Info } from 'lucide-react'
import Logo from './Logo'
import { useApp } from '../lib/app'
import { GOALS, FOOD_TYPES, macroSplit, nextMealIndex } from '../lib/diet'
import { fmtDate, fmtTime, nowTime } from '../lib/calc'

// Indian food-type mark: a square with a dot (green = veg, red = non-veg).
export function FoodMark({ type, label }) {
  const t = FOOD_TYPES[type] || FOOD_TYPES.veg
  return (
    <span className="food-mark" title={t.label}>
      <i style={{ borderColor: t.color }}><b style={{ background: t.color }} /></i>{label && t.label}
    </span>
  )
}

export function MacroBar({ plan }) {
  const s = macroSplit(plan)
  return (
    <div className="macro-bar" aria-label={`Protein ${s.protein}%, carbs ${s.carbs}%, fat ${s.fat}%`}>
      <span className="mp" style={{ width: `${s.protein}%` }} />
      <span className="mc" style={{ width: `${s.carbs}%` }} />
      <span className="mf" style={{ width: `${s.fat}%` }} />
    </div>
  )
}

// Print only the diet sheet: copy it into its own top-level box so the page or modal behind it can't break the layout.
export function printSheet() {
  const sheet = document.querySelector('.diet-sheet')
  if (!sheet) return
  const box = document.createElement('div')
  box.id = 'print-root'
  box.appendChild(sheet.cloneNode(true))
  document.body.appendChild(box)
  document.body.classList.add('print-sheet')
  const done = () => { box.remove(); document.body.classList.remove('print-sheet'); window.removeEventListener('afterprint', done) }
  window.addEventListener('afterprint', done)
  window.print()
}

// The diet plan as a member sees it: header, daily targets, meal timeline, notes.
// plan: a diet_plans or member_diets row. member: optional { full_name }. live: highlight the next meal.
export default function DietSheet({ plan, member, live }) {
  const { settings } = useApp()
  const goal = GOALS[plan.goal] || GOALS.maintain
  const split = macroSplit(plan)
  const meals = plan.meals || []
  const next = live ? nextMealIndex(meals, nowTime().slice(0, 5)) : -1
  const glasses = Math.round(Number(plan.water_l || 0) * 4) // 250 ml glasses

  return (
    <article className="diet-sheet">
      <header className={`ds-head tone-${goal.tone}`}>
        <div className="ds-brand"><Logo name={settings.gym_name} light small /></div>
        <div className="ds-title">
          <span className="ds-kicker">Diet plan</span>
          <h2>{plan.name}</h2>
          <div className="ds-tags">
            <span className="ds-goal">{goal.label}</span>
            <span className="ds-food"><FoodMark type={plan.food_type} label /></span>
          </div>
        </div>
        {(member || plan.start_date) && (
          <dl className="ds-meta">
            {member && <div><dt>Prepared for</dt><dd>{member.full_name}</dd></div>}
            {plan.start_date && <div><dt>From</dt><dd>{fmtDate(plan.start_date)}</dd></div>}
            {plan.review_date && <div><dt>Review on</dt><dd>{fmtDate(plan.review_date)}</dd></div>}
          </dl>
        )}
      </header>

      <section className="ds-targets">
        <div className="ds-kcal">
          <Flame size={20} />
          <b>{Number(plan.calories).toLocaleString('en-IN')}</b><span>kcal / day</span>
        </div>
        <div className="ds-macros">
          {[['Protein', plan.protein, split.protein, 'mp'], ['Carbs', plan.carbs, split.carbs, 'mc'], ['Fat', plan.fat, split.fat, 'mf']].map(([l, g, p, c]) => (
            <div key={l} className="ds-macro"><i className={c} /><span>{l}</span><b>{g}<small>g</small></b><em>{p}%</em></div>
          ))}
          <MacroBar plan={plan} />
        </div>
        <div className="ds-water">
          <Droplets size={18} /><b>{plan.water_l} L</b><span>water</span>
          <div className="ds-glasses" aria-hidden="true">{Array.from({ length: Math.min(glasses, 16) }, (_, i) => <i key={i} />)}</div>
        </div>
      </section>

      {plan.coach_note && (
        <div className="ds-note coach"><MessageSquareQuote size={18} /><div><b>Coach's note</b><p>{plan.coach_note}</p></div></div>
      )}

      <section className="ds-meals">
        {meals.length === 0 && <div className="empty">No meals added yet.</div>}
        {meals.map((m, i) => (
          <div key={i} className={`ds-meal ${i === next ? 'next' : ''} ${live && next !== -1 && i < next ? 'past' : ''}`}>
            <div className="ds-time"><Clock size={13} />{fmtTime(m.time)}</div>
            <div className="ds-dot" />
            <div className="ds-card">
              <div className="ds-card-head"><h4>{m.name}</h4>{i === next && <span className="ds-next">Up next</span>}</div>
              <ul>
                {m.items.map((it, j) => <li key={j}><span>{it.food}</span><i /><b>{it.qty}</b></li>)}
              </ul>
            </div>
          </div>
        ))}
      </section>

      {plan.notes && <div className="ds-note"><Info size={18} /><div><b>Guidelines</b><p>{plan.notes}</p></div></div>}
      <footer className="ds-foot">Prepared by {settings.gym_name} · Follow the plan, drink your water, and talk to your coach before changing it.</footer>
    </article>
  )
}
