import { ArrowUp, ArrowDown, Lock } from 'lucide-react'
import { supabase, q } from '../../lib/supabase'
import { useApp } from '../../lib/app'
import { useUi } from '../../components/ui'
import { Icon } from '../../components/icons'

// Turn modules on/off per portal and set their order. Sidebars and the landing page follow this table.
export default function Modules() {
  const { modules, loadModules } = useApp()
  const { toast, fail } = useUi()

  const patch = async (m, change) => {
    try { await q(supabase.from('modules').update(change).eq('key', m.key)); await loadModules() } catch (e) { fail(e) }
  }
  const move = async (i, dir) => {
    const a = modules[i], b = modules[i + dir]
    if (!b) return
    try {
      await Promise.all([
        q(supabase.from('modules').update({ sort_order: b.sort_order }).eq('key', a.key)),
        q(supabase.from('modules').update({ sort_order: a.sort_order }).eq('key', b.key)),
      ])
      await loadModules()
      toast('Order saved')
    } catch (e) { fail(e) }
  }
  const Toggle = ({ m, field, allowed = true }) => allowed
    ? <button className={`switch ${m[field] ? 'on' : ''}`} disabled={m.locked && (field === 'is_enabled' || field === 'show_in_admin')} onClick={() => patch(m, { [field]: !m[field] })} aria-label={field} />
    : <span className="faint">—</span>

  return (
    <>
      <div className="page-head">
        <div><span className="kicker">Settings</span><h1>Modules</h1><p>Choose what appears in the admin portal, the member portal and on the website. Switched-off modules are blocked on the server too.</p></div>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Order</th><th>Module</th><th>Enabled</th><th>Admin portal</th><th>Member portal</th><th>Website</th></tr></thead>
            <tbody>
              {modules.map((m, i) => (
                <tr key={m.key} style={{ opacity: m.is_enabled ? 1 : 0.55 }}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <span className="num faint" style={{ display: 'inline-block', width: 22 }}>{i + 1}</span>
                    <button className="act" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowUp size={15} /></button>
                    <button className="act" onClick={() => move(i, 1)} disabled={i === modules.length - 1} aria-label="Move down"><ArrowDown size={15} /></button>
                  </td>
                  <td><div className="person"><span className="stat-ic volt" style={{ width: 34, height: 34 }}><Icon name={m.icon} size={16} /></span><div><b>{m.name}</b><small>{m.key}{m.locked && <> · <Lock size={11} /> always on</>}</small></div></div></td>
                  <td><Toggle m={m} field="is_enabled" /></td>
                  <td><Toggle m={m} field="show_in_admin" allowed={m.admin_allowed} /></td>
                  <td><Toggle m={m} field="show_in_user" allowed={m.user_allowed} /></td>
                  <td><Toggle m={m} field="show_on_landing" allowed={m.landing_allowed} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="faint" style={{ fontSize: 12.5, marginTop: 12 }}>Per-member exceptions: Users → <b>Module access</b> on a member's row.</p>
    </>
  )
}
