import { useState } from 'react'
import { Plus, Pencil, Package as Pkg, Star } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Modal, Field, EmptyRow, useUi } from '../components/ui'
import { inr, exGst } from '../lib/calc'

export default function Packages() {
  const { packages, groups, settings, reload } = useApp()
  const { toast, fail } = useUi()
  const [editing, setEditing] = useState(null)
  const [show, setShow] = useState('active')
  const list = packages.filter((p) => show === 'all' || p.active)

  const toggle = async (p) => {
    try { await q(supabase.from('packages').update({ active: !p.active }).eq('id', p.id)); await reload(); toast(p.active ? 'Package hidden from sale' : 'Package available for sale') } catch (e) { fail(e) }
  }

  const toggleWeb = async (p) => {
    try { await q(supabase.from('packages').update({ show_on_landing: !p.show_on_landing }).eq('id', p.id)); await reload() } catch (e) { fail(e) }
  }

  return (
    <>
      <div className="page-head">
        <div><div className="crumb">Memberships</div><h1>Packages & Plans</h1><p>Plans you sell at the front desk. Prices include GST.</p></div>
        <button className="btn primary" onClick={() => setEditing({})}><Plus size={16} />New package</button>
      </div>
      <div className="card">
        <div className="table-tools">
          <div className="seg">
            <button className={show === 'active' ? 'on' : ''} onClick={() => setShow('active')}>On sale</button>
            <button className={show === 'all' ? 'on' : ''} onClick={() => setShow('all')}>All</button>
          </div>
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Package</th><th>Activity</th><th>Type</th><th>Duration</th><th className="right">Price (incl. GST)</th><th className="right">Ex-GST</th><th>On sale</th><th>On website</th><th className="right">Edit</th></tr></thead>
            <tbody>
              {list.length === 0 ? <EmptyRow cols={9} text="No packages yet" /> : list.map((p) => (
                <tr key={p.id}>
                  <td><div className="person"><span className="stat-ic bg-violet" style={{ width: 34, height: 34 }}><Pkg size={16} /></span><div><b>{p.name}</b>{p.is_highlight && <small className="row" style={{ gap: 4 }}><Star size={11} />Most popular</small>}</div></div></td>
                  <td><span className="chip">{p.activity}</span></td>
                  <td>{p.plan_type === 'pt' ? <span className="badge orange">Personal training</span> : <span className="badge gray">Basic</span>}</td>
                  <td>{p.duration_days} days</td>
                  <td className="right num"><b>{inr(p.price)}</b></td>
                  <td className="right num muted">{inr(exGst(p.price, settings.gst_percent))}</td>
                  <td><button className={`switch ${p.active ? 'on' : ''}`} onClick={() => toggle(p)} aria-label="On sale" /></td>
                  <td><button className={`switch ${p.show_on_landing ? 'on' : ''}`} onClick={() => toggleWeb(p)} aria-label="On website" /></td>
                  <td className="right"><button className="act" onClick={() => setEditing(p)}><Pencil size={15} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {editing && <PackageForm pkg={editing} groups={groups} onClose={() => setEditing(null)} onSaved={reload} />}
    </>
  )
}

function PackageForm({ pkg, groups, onClose, onSaved }) {
  const { toast, fail } = useUi()
  const [f, setF] = useState({ name: pkg.name || '', activity: pkg.activity || 'Gym', duration_days: pkg.duration_days || 30, price: pkg.price ?? '', plan_type: pkg.plan_type || 'basic', features: (pkg.features || []).join('\n'), is_highlight: Boolean(pkg.is_highlight), show_on_landing: pkg.show_on_landing ?? true })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = async (e) => {
    e.preventDefault()
    try {
      const row = { ...f, name: f.name.trim().toUpperCase(), duration_days: Number(f.duration_days), price: Number(f.price), features: f.features.split('\n').map((x) => x.trim()).filter(Boolean) }
      await q(pkg.id ? supabase.from('packages').update(row).eq('id', pkg.id) : supabase.from('packages').insert(row))
      await onSaved()
      toast('Package saved')
      onClose()
    } catch (err) { fail(err) }
  }
  return (
    <Modal title={pkg.id ? 'Edit package' : 'New package'} onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" form="pkg-form">Save</button></>}>
      <form id="pkg-form" className="grid2" onSubmit={save}>
        <Field label="Name *" className="span2"><input className="input" required value={f.name} onChange={set('name')} placeholder="GYM 3 MONTH" autoFocus /></Field>
        <Field label="Activity">
          <input className="input" list="acts" value={f.activity} onChange={set('activity')} required />
          <datalist id="acts">{groups.map((g) => <option key={g} value={g} />)}</datalist>
        </Field>
        <Field label="Type">
          <div className="seg">
            <button type="button" className={f.plan_type === 'basic' ? 'on' : ''} onClick={() => setF({ ...f, plan_type: 'basic' })}>Basic</button>
            <button type="button" className={f.plan_type === 'pt' ? 'on' : ''} onClick={() => setF({ ...f, plan_type: 'pt' })}>Personal training</button>
          </div>
        </Field>
        <Field label="Duration (days) *" hint="30 = 1 month, 90 = 3 months, 365 = 1 year"><input className="input" type="number" min="1" required value={f.duration_days} onChange={set('duration_days')} /></Field>
        <Field label="Price incl. GST (₹) *"><input className="input" type="number" min="0" step="1" required value={f.price} onChange={set('price')} /></Field>
        <Field label="Features shown on the website" hint="One per line" className="span2"><textarea className="input" rows={3} value={f.features} onChange={set('features')} /></Field>
        <label className="row" style={{ gap: 10, fontWeight: 600, fontSize: 13 }}><button type="button" className={`switch ${f.is_highlight ? 'on' : ''}`} onClick={() => setF({ ...f, is_highlight: !f.is_highlight })} />Mark as "Most popular"</label>
        <label className="row" style={{ gap: 10, fontWeight: 600, fontSize: 13 }}><button type="button" className={`switch ${f.show_on_landing ? 'on' : ''}`} onClick={() => setF({ ...f, show_on_landing: !f.show_on_landing })} />Show on website</label>
      </form>
    </Modal>
  )
}
