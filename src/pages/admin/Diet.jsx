import { useCallback, useEffect, useState } from 'react'
import { Plus, Pencil, Copy, Trash2, Eye, Send, Printer, Search, X, UtensilsCrossed, Users, CircleStop, Salad } from 'lucide-react'
import { supabase, q, qc } from '../../lib/supabase'
import { Modal, Field, Spinner, EmptyRow, Pager, PageSize, Avatar, useDebounced, useUi } from '../../components/ui'
import MemberPicker from '../../components/MemberPicker'
import DietSheet, { FoodMark, MacroBar, printSheet } from '../../components/DietSheet'
import { GOALS, FOOD_TYPES, DEFAULT_MEALS, macroSplit, cleanMeals } from '../../lib/diet'
import { isoDate, addDays, fmtDate } from '../../lib/calc'

export default function Diet() {
  const [tab, setTab] = useState('templates')
  const [plans, setPlans] = useState(null)
  const [usage, setUsage] = useState({})
  const [editing, setEditing] = useState(null)
  const [assigning, setAssigning] = useState(null)
  const [preview, setPreview] = useState(null)
  const { toast, fail, confirm } = useUi()

  const load = useCallback(async () => {
    try {
      const [p, active] = await Promise.all([
        q(supabase.from('diet_plans').select('*').order('created_at')),
        q(supabase.from('member_diets').select('plan_id').eq('status', 'active')),
      ])
      setPlans(p)
      setUsage(active.reduce((u, r) => ({ ...u, [r.plan_id]: (u[r.plan_id] || 0) + 1 }), {}))
    } catch (e) { fail(e); setPlans([]) }
  }, [fail])
  useEffect(() => { load() }, [load])

  const remove = async (p) => {
    const ok = await confirm({ title: `Delete "${p.name}"?`, danger: true, okText: 'Delete', message: 'Members who already have this plan keep their copy.' })
    if (!ok) return
    try { await q(supabase.from('diet_plans').delete().eq('id', p.id)); toast('Template deleted'); load() } catch (e) { fail(e) }
  }
  const duplicate = (p) => setEditing({ ...p, id: undefined, name: `${p.name} (copy)` })

  return (
    <>
      <div className="page-head">
        <div><div className="crumb">Members</div><h1>Diet Plans</h1><p>Build diet templates and assign them to members. Each member gets a notification.</p></div>
        <div className="row wrap">
          <button className="btn" onClick={() => setAssigning({})}><Send size={16} />Assign plan</button>
          <button className="btn primary" onClick={() => setEditing({})}><Plus size={16} />New template</button>
        </div>
      </div>

      <div className="seg" style={{ marginBottom: 18 }}>
        <button className={tab === 'templates' ? 'on' : ''} onClick={() => setTab('templates')}>Templates</button>
        <button className={tab === 'assigned' ? 'on' : ''} onClick={() => setTab('assigned')}>Assigned to members</button>
      </div>

      {tab === 'templates' && (!plans ? <Spinner /> : plans.length === 0 ? (
        <div className="card empty"><Salad size={34} /><div>No diet templates yet.</div><button className="btn primary" onClick={() => setEditing({})}><Plus size={16} />Create the first one</button></div>
      ) : (
        <div className="diet-grid">
          {plans.map((p) => <DietCard key={p.id} plan={p} used={usage[p.id] || 0}
            onAssign={() => setAssigning({ plan: p })} onPreview={() => setPreview({ plan: p })}
            onEdit={() => setEditing(p)} onCopy={() => duplicate(p)} onDelete={() => remove(p)} />)}
          <button className="diet-card add" onClick={() => setEditing({})}><Plus size={28} /><b>New template</b><span>Start from the standard day of meals</span></button>
        </div>
      ))}

      {tab === 'assigned' && <Assigned onPreview={setPreview} onChanged={load} />}

      {editing && <PlanEditor plan={editing} onClose={() => setEditing(null)} onSaved={load} />}
      {assigning && plans && <AssignModal plans={plans} plan={assigning.plan} onClose={() => setAssigning(null)} onDone={() => { load(); setTab('assigned') }} />}
      {preview && (
        <Modal wide title="Diet plan" onClose={() => setPreview(null)}
          footer={<><button className="btn" onClick={() => setPreview(null)}>Close</button><button className="btn primary" onClick={printSheet}><Printer size={16} />Print / PDF</button></>}>
          <DietSheet plan={preview.plan} member={preview.member} />
        </Modal>
      )}
    </>
  )
}

function DietCard({ plan, used, onAssign, onPreview, onEdit, onCopy, onDelete }) {
  const goal = GOALS[plan.goal] || GOALS.maintain
  const split = macroSplit(plan)
  const items = plan.meals.reduce((n, m) => n + m.items.length, 0)
  return (
    <div className={`diet-card tone-${goal.tone}`} role="button" tabIndex={0} title="Open plan" onClick={onPreview}
      onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && onPreview()}>
      <div className="dc-top">
        <span className="dc-goal">{goal.label}</span>
        <FoodMark type={plan.food_type} label />
      </div>
      <h3 className="dc-name">{plan.name}</h3>
      <div className="dc-kcal"><b>{Number(plan.calories).toLocaleString('en-IN')}</b><span>kcal / day</span></div>
      <MacroBar plan={plan} />
      <div className="dc-macros">
        <span><i className="mp" />P {plan.protein}g <em>{split.protein}%</em></span>
        <span><i className="mc" />C {plan.carbs}g <em>{split.carbs}%</em></span>
        <span><i className="mf" />F {plan.fat}g <em>{split.fat}%</em></span>
      </div>
      <div className="dc-meals">
        {plan.meals.slice(0, 4).map((m, i) => <span key={i}>{m.name}</span>)}
        {plan.meals.length > 4 && <span>+{plan.meals.length - 4}</span>}
      </div>
      <div className="dc-foot">
        <span className="muted"><UtensilsCrossed size={13} />{plan.meals.length} meals · {items} items</span>
        <span className={used ? 'dc-used' : 'muted'}><Users size={13} />{used} on plan</span>
      </div>
      <div className="dc-actions" onClick={(e) => e.stopPropagation()}>
        <button className="btn sm primary grow" onClick={onAssign}><Send size={14} />Assign</button>
        <button className="act" title="Edit" onClick={onEdit}><Pencil size={15} /></button>
        <button className="act" title="Duplicate" onClick={onCopy}><Copy size={15} /></button>
        <button className="act red" title="Delete" onClick={onDelete}><Trash2 size={15} /></button>
      </div>
    </div>
  )
}

function PlanEditor({ plan, onClose, onSaved }) {
  const { toast, fail } = useUi()
  const [f, setF] = useState({
    name: plan.name || '', goal: plan.goal || 'fat_loss', food_type: plan.food_type || 'veg',
    calories: plan.calories ?? 1800, protein: plan.protein ?? 100, carbs: plan.carbs ?? 200, fat: plan.fat ?? 60,
    water_l: plan.water_l ?? 3, notes: plan.notes || '',
  })
  const [meals, setMeals] = useState(() => structuredClone(plan.meals?.length ? plan.meals : DEFAULT_MEALS))
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const putMeal = (i, change) => setMeals((ms) => ms.map((m, j) => (j === i ? { ...m, ...change } : m)))
  const putItem = (i, k, change) => putMeal(i, { items: meals[i].items.map((it, j) => (j === k ? { ...it, ...change } : it)) })
  const macroKcal = macroSplit({ protein: Number(f.protein), carbs: Number(f.carbs), fat: Number(f.fat) }).kcal
  const off = Number(f.calories) ? Math.abs(macroKcal - Number(f.calories)) / Number(f.calories) : 0

  const save = async (e) => {
    e.preventDefault()
    const clean = cleanMeals(meals)
    if (!clean.length) return fail(new Error('Add at least one meal with a food item.'))
    setBusy(true)
    try {
      const row = { ...f, name: f.name.trim(), calories: Number(f.calories), protein: Number(f.protein), carbs: Number(f.carbs), fat: Number(f.fat), water_l: Number(f.water_l), notes: f.notes.trim(), meals: clean }
      await q(plan.id ? supabase.from('diet_plans').update(row).eq('id', plan.id) : supabase.from('diet_plans').insert(row))
      toast('Template saved')
      await onSaved()
      onClose()
    } catch (err) { fail(err) } finally { setBusy(false) }
  }

  return (
    <Modal wide title={plan.id ? 'Edit diet template' : 'New diet template'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" form="diet-form" disabled={busy}>{busy ? 'Saving…' : 'Save template'}</button></>}>
      <form id="diet-form" className="stack" onSubmit={save}>
        <Field label="Template name *"><input className="input" required value={f.name} onChange={set('name')} placeholder="Lean Cut – Veg" autoFocus /></Field>
        <div className="grid2">
          <Field label="Goal">
            <div className="seg">{Object.entries(GOALS).map(([k, g]) => <button type="button" key={k} className={f.goal === k ? 'on' : ''} onClick={() => setF({ ...f, goal: k })}>{g.label}</button>)}</div>
          </Field>
          <Field label="Food type">
            <div className="seg">{Object.entries(FOOD_TYPES).map(([k, t]) => <button type="button" key={k} className={f.food_type === k ? 'on' : ''} onClick={() => setF({ ...f, food_type: k })}>{t.label}</button>)}</div>
          </Field>
        </div>
        <div className="macro-inputs">
          <Field label="Calories (kcal)"><input className="input" type="number" min="0" value={f.calories} onChange={set('calories')} /></Field>
          <Field label="Protein (g)"><input className="input" type="number" min="0" value={f.protein} onChange={set('protein')} /></Field>
          <Field label="Carbs (g)"><input className="input" type="number" min="0" value={f.carbs} onChange={set('carbs')} /></Field>
          <Field label="Fat (g)"><input className="input" type="number" min="0" value={f.fat} onChange={set('fat')} /></Field>
          <Field label="Water (L)"><input className="input" type="number" min="0" step="0.5" value={f.water_l} onChange={set('water_l')} /></Field>
        </div>
        <div className={`alert ${off > 0.1 ? 'amber' : 'green'}`} style={{ marginTop: -6 }}>
          Protein, carbs and fat add up to <b>&nbsp;{macroKcal.toLocaleString('en-IN')} kcal</b>
          {off > 0.1 ? <>, which is far from the {Number(f.calories).toLocaleString('en-IN')} kcal target.</> : <>, close to the target.</>}
        </div>

        <div>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
            <b>Meals of the day</b>
            <button type="button" className="btn sm" onClick={() => setMeals([...meals, { name: '', time: '', items: [{ food: '', qty: '' }] }])}><Plus size={14} />Add meal</button>
          </div>
          <div className="meal-editor">
            {meals.map((m, i) => (
              <div key={i} className="me-meal">
                <div className="me-head">
                  <input className="input sm" type="time" style={{ width: 120 }} value={m.time} onChange={(e) => putMeal(i, { time: e.target.value })} aria-label="Time" />
                  <input className="input sm grow" placeholder="Meal name (e.g. Breakfast)" value={m.name} onChange={(e) => putMeal(i, { name: e.target.value })} />
                  <button type="button" className="act red" onClick={() => setMeals(meals.filter((_, j) => j !== i))} aria-label="Remove meal"><Trash2 size={15} /></button>
                </div>
                {m.items.map((it, k) => (
                  <div key={k} className="me-item">
                    <input className="input sm grow" placeholder="Food (e.g. Paneer bhurji)" value={it.food} onChange={(e) => putItem(i, k, { food: e.target.value })} />
                    <input className="input sm" style={{ width: 130 }} placeholder="Qty (100 g)" value={it.qty} onChange={(e) => putItem(i, k, { qty: e.target.value })} />
                    <button type="button" className="act" onClick={() => putMeal(i, { items: m.items.filter((_, j) => j !== k) })} aria-label="Remove item"><X size={15} /></button>
                  </div>
                ))}
                <button type="button" className="btn sm ghost" onClick={() => putMeal(i, { items: [...m.items, { food: '', qty: '' }] })}><Plus size={13} />Add item</button>
              </div>
            ))}
          </div>
          <div className="hint" style={{ marginTop: 6 }}>Empty rows are skipped. Meals are sorted by time when you save.</div>
        </div>

        <Field label="Guidelines" hint="Shown at the bottom of the plan, e.g. no sugar, walk 8,000 steps.">
          <textarea className="input" rows={3} value={f.notes} onChange={set('notes')} />
        </Field>
      </form>
    </Modal>
  )
}

function AssignModal({ plans, plan, onClose, onDone }) {
  const { toast, fail } = useUi()
  const today = isoDate()
  const [planId, setPlanId] = useState(plan?.id || plans[0]?.id || '')
  const [members, setMembers] = useState([])
  const [start, setStart] = useState(today)
  const [review, setReview] = useState(addDays(today, 28))
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const chosen = plans.find((p) => p.id === planId)
  const add = (m) => m && setMembers((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]))

  const submit = async (e) => {
    e.preventDefault()
    if (!chosen) return fail(new Error('Pick a diet template.'))
    if (!members.length) return fail(new Error('Add at least one member.'))
    setBusy(true)
    try {
      const { data, error } = await supabase.rpc('assign_diet', { p_plan: planId, p_members: members.map((m) => m.id), p_start: start, p_review: review || null, p_note: note.trim() })
      if (error) throw error
      toast(`"${chosen.name}" assigned to ${data} member${data === 1 ? '' : 's'}. They have been notified.`)
      onDone()
      onClose()
    } catch (err) { fail(err) } finally { setBusy(false) }
  }

  return (
    <Modal title="Assign diet plan" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" form="assign-form" disabled={busy || !members.length}><Send size={15} />{busy ? 'Assigning…' : `Assign${members.length ? ` to ${members.length}` : ''}`}</button></>}>
      <form id="assign-form" className="stack" onSubmit={submit}>
        <Field label="Diet template">
          <select className="select" value={planId} onChange={(e) => setPlanId(e.target.value)}>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.calories} kcal</option>)}
          </select>
        </Field>
        {chosen && (
          <div className={`assign-plan tone-${(GOALS[chosen.goal] || GOALS.maintain).tone}`}>
            <FoodMark type={chosen.food_type} />
            <div className="grow"><b>{chosen.name}</b><div className="muted" style={{ fontSize: 12 }}>{GOALS[chosen.goal]?.label} · {chosen.meals.length} meals · P {chosen.protein}g / C {chosen.carbs}g / F {chosen.fat}g</div></div>
            <b className="num">{chosen.calories} kcal</b>
          </div>
        )}
        <Field label={`Members${members.length ? ` (${members.length})` : ''}`} hint="Search and add as many members as you like. Their current plan (if any) is ended.">
          {members.length > 0 && (
            <div className="member-chips">
              {members.map((m) => (
                <span key={m.id} className="member-chip">
                  <Avatar name={m.full_name} src={m.photo_url} size="xs" />{m.full_name}
                  <button type="button" onClick={() => setMembers(members.filter((x) => x.id !== m.id))} aria-label={`Remove ${m.full_name}`}><X size={13} /></button>
                </span>
              ))}
            </div>
          )}
          <MemberPicker value={null} onChange={add} />
        </Field>
        <div className="grid2">
          <Field label="Start date"><input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} required /></Field>
          <Field label="Review date" hint="When the coach checks progress"><input className="input" type="date" value={review} min={start} onChange={(e) => setReview(e.target.value)} /></Field>
        </div>
        <Field label="Note for the member" hint="Shown on their plan and in the notification">
          <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Skip sugar in tea. Message me if you feel low on energy." />
        </Field>
      </form>
    </Modal>
  )
}

function Assigned({ onPreview, onChanged }) {
  const { toast, fail, confirm } = useUi()
  const [status, setStatus] = useState('active')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const term = useDebounced(search.trim())
  const today = isoDate()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const start = (page - 1) * pageSize
      let query = supabase.from('member_diets').select('*, members!inner(full_name, member_no, phone, photo_url)', { count: 'exact' })
      if (status !== 'all') query = query.eq('status', status)
      if (term) {
        const safe = term.replace(/[,()%]/g, '')
        query = query.or(`full_name.ilike.%${safe}%,phone.ilike.%${safe}%`, { referencedTable: 'members' })
      }
      const res = await qc(query.order('created_at', { ascending: false }).range(start, start + pageSize - 1))
      setRows(res.data)
      setTotal(res.count)
    } catch (e) { fail(e) } finally { setLoading(false) }
  }, [status, term, page, pageSize, fail])
  useEffect(() => { load() }, [load])
  useEffect(() => { setPage(1) }, [status, term, pageSize])

  const end = async (r) => {
    const ok = await confirm({ title: 'End this diet plan?', okText: 'End plan', message: `${r.members.full_name} will no longer see "${r.name}" as their current plan.` })
    if (!ok) return
    try { await q(supabase.from('member_diets').update({ status: 'ended' }).eq('id', r.id)); toast('Plan ended'); load(); onChanged() } catch (e) { fail(e) }
  }

  return (
    <div className="card">
      <div className="table-tools">
        <div className="seg">
          {[['active', 'Active'], ['ended', 'Ended'], ['all', 'All']].map(([k, t]) => <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{t}</button>)}
        </div>
        <div className="searchbox grow" style={{ maxWidth: 320 }}>
          <Search size={16} /><input className="input sm" placeholder="Search member name or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="grow" />
        <PageSize value={pageSize} onChange={setPageSize} />
      </div>
      <div className="table-wrap">
        <table className="tbl">
          <thead><tr><th>Member</th><th>Diet plan</th><th className="right">Calories</th><th>Start</th><th>Review</th><th>Status</th><th className="right">Actions</th></tr></thead>
          <tbody>
            {rows.length === 0 ? <EmptyRow cols={7} loading={loading} text="No diet plans assigned yet" /> : rows.map((r) => (
              <tr key={r.id} className="clickable" onClick={() => onPreview({ plan: r, member: r.members })}>
                <td><div className="person"><Avatar name={r.members.full_name} src={r.members.photo_url} size="sm" /><div><b>{r.members.full_name}</b><small>#{r.members.member_no} · {r.members.phone}</small></div></div></td>
                <td><div className="row" style={{ gap: 8 }}><FoodMark type={r.food_type} /><div><b style={{ fontWeight: 600 }}>{r.name}</b><div className="muted" style={{ fontSize: 12 }}>{GOALS[r.goal]?.label}</div></div></div></td>
                <td className="right num"><b>{r.calories}</b> <span className="muted">kcal</span></td>
                <td>{fmtDate(r.start_date)}</td>
                <td>{r.review_date ? (r.status === 'active' && r.review_date <= today ? <span className="badge amber">Due {fmtDate(r.review_date)}</span> : fmtDate(r.review_date)) : '—'}</td>
                <td>{r.status === 'active' ? <span className="badge green">Active</span> : <span className="badge gray">Ended</span>}</td>
                <td className="right" style={{ whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                  <button className="act" title="View plan" onClick={() => onPreview({ plan: r, member: r.members })}><Eye size={15} /></button>
                  {r.status === 'active' && <button className="act red" title="End plan" onClick={() => end(r)}><CircleStop size={15} /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} pageSize={pageSize} total={total} onPage={setPage} />
    </div>
  )
}
