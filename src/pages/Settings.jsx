import { useEffect, useState } from 'react'
import { supabase, q } from '../lib/supabase'
import { useApp } from '../lib/app'
import { Upload } from 'lucide-react'
import { Field, useUi } from '../components/ui'
import Logo from '../components/Logo'

export default function Settings() {
  const { settings, reload } = useApp()
  const { toast, fail } = useUi()
  const [f, setF] = useState(settings)
  useEffect(() => setF(settings), [settings]) // settings may load after mount
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const save = async (e) => {
    e.preventDefault()
    try {
      await q(supabase.from('app_settings').update({
        gym_name: f.gym_name.trim(), gst_percent: Number(f.gst_percent), expiring_days: Number(f.expiring_days), logo_url: f.logo_url || null,
      }).eq('id', 1))
      await reload()
      toast('Settings saved')
    } catch (err) { fail(/logo_url/.test(err.message) ? new Error('Run supabase/005_logo_checkout.sql once in Supabase to enable the logo.') : err) }
  }
  const [uploading, setUploading] = useState(false)
  const uploadLogo = async (file) => {
    if (!file) return
    if (file.size > 2 * 1024 * 1024) return fail(new Error('Logo must be under 2 MB.'))
    setUploading(true)
    try {
      const path = `branding/logo-${Date.now()}.${file.name.split('.').pop()}`
      const { error } = await supabase.storage.from('site-assets').upload(path, file)
      if (error) throw error
      setF((x) => ({ ...x, logo_url: supabase.storage.from('site-assets').getPublicUrl(path).data.publicUrl }))
    } catch (err) { fail(err) } finally { setUploading(false) }
  }
  return (
    <>
      <div className="page-head"><div><div className="crumb">Setting</div><h1>Gym Settings</h1></div></div>
      <form className="card" style={{ maxWidth: 640 }} onSubmit={save}>
        <div className="card-body stack">
          <Field label="Logo" hint="Square PNG or JPG, at least 128×128. Used on the website, menus, login page, invoices, emails and browser tab. Click Save settings after uploading.">
            <div className="logo-pick">
              <div className="logo-preview"><Logo name={f.gym_name || 'Gym'} light src={f.logo_url || null} /></div>
              <label className="btn" style={{ cursor: 'pointer' }}><Upload size={15} />{uploading ? 'Uploading…' : f.logo_url ? 'Change logo' : 'Upload logo'}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => uploadLogo(e.target.files[0])} />
              </label>
              {f.logo_url && <button type="button" className="btn ghost" onClick={() => setF({ ...f, logo_url: null })}>Use default logo</button>}
            </div>
          </Field>
          <Field label="Gym name" hint="Shown on invoices and in the top bar"><input className="input" required value={f.gym_name} onChange={set('gym_name')} /></Field>
          <div className="grid2">
            <Field label="GST %" hint="Applied to new invoices only"><input className="input" type="number" min="0" max="28" step="0.01" required value={f.gst_percent} onChange={set('gst_percent')} /></Field>
            <Field label="Expiring soon (days)" hint="Memberships ending within this many days are flagged"><input className="input" type="number" min="1" max="60" required value={f.expiring_days} onChange={set('expiring_days')} /></Field>
          </div>
        </div>
        <div className="modal-foot" style={{ borderRadius: '0 0 14px 14px' }}><button className="btn primary">Save settings</button></div>
      </form>
    </>
  )
}

