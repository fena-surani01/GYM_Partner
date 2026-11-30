import { useCallback, useEffect, useState } from 'react'
import { ArrowUp, ArrowDown, Plus, Trash2, Upload, ExternalLink, Save } from 'lucide-react'
import { Link } from 'react-router-dom'
import { supabase, q } from '../../lib/supabase'
import { useApp } from '../../lib/app'
import { Field, Spinner, useUi } from '../../components/ui'
import { FEATURE_ICONS, Icon } from '../../components/icons'

const NAMES = { hero: 'Hero banner', features: 'Features', plans: 'Plans & pricing', about: 'About', contact: 'Contact' }

// Edit every landing-page section without code: text, images, visibility and order.
export default function LandingEditor() {
  const { canSee } = useApp()
  const { toast, fail } = useUi()
  const [rows, setRows] = useState(null)

  const load = useCallback(async () => {
    try { setRows(await q(supabase.from('landing_sections').select('*').order('sort_order'))) } catch (e) { fail(e) }
  }, [fail])
  useEffect(() => { load() }, [load])

  const update = (key, change) => setRows((r) => r.map((s) => (s.key === key ? { ...s, ...change } : s)))
  const setContent = (key, change) => setRows((r) => r.map((s) => (s.key === key ? { ...s, content: { ...s.content, ...change } } : s)))

  const save = async (s) => {
    try {
      await q(supabase.from('landing_sections').update({ title: s.title, subtitle: s.subtitle, content: s.content, is_visible: s.is_visible, updated_at: new Date().toISOString() }).eq('key', s.key))
      toast(`${NAMES[s.key]} saved`)
    } catch (e) { fail(e) }
  }
  const move = async (i, dir) => {
    const a = rows[i], b = rows[i + dir]
    try {
      await Promise.all([
        q(supabase.from('landing_sections').update({ sort_order: b.sort_order }).eq('key', a.key)),
        q(supabase.from('landing_sections').update({ sort_order: a.sort_order }).eq('key', b.key)),
      ])
      load()
    } catch (e) { fail(e) }
  }
  const toggle = async (s) => {
    update(s.key, { is_visible: !s.is_visible })
    try { await q(supabase.from('landing_sections').update({ is_visible: !s.is_visible }).eq('key', s.key)) } catch (e) { fail(e) }
  }

  if (!rows) return <Spinner />
  return (
    <>
      <div className="page-head">
        <div><span className="kicker">Settings</span><h1>Landing page</h1><p>Your public website. Changes go live as soon as you save.</p></div>
        <a className="btn" href="/" target="_blank" rel="noreferrer"><ExternalLink size={16} />Open website</a>
      </div>
      <div className="stack">
        {rows.map((s, i) => (
          <div key={s.key} className={`card ${s.is_visible ? '' : 'dim'}`}>
            <div className="card-head">
              <div className="row">
                <span className="num faint">{String(i + 1).padStart(2, '0')}</span>
                <h3>{NAMES[s.key]}</h3>
                {!s.is_visible && <span className="badge gray">Hidden</span>}
              </div>
              <div className="row">
                <button className="act" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp size={15} /></button>
                <button className="act" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown size={15} /></button>
                <label className="row muted" style={{ gap: 8, fontSize: 13, fontWeight: 600 }}>
                  <button className={`switch ${s.is_visible ? 'on' : ''}`} onClick={() => toggle(s)} aria-label="Visible" />Visible
                </label>
              </div>
            </div>
            <div className="card-body stack">
              <div className="grid2">
                <Field label="Title"><input className="input" value={s.title} onChange={(e) => update(s.key, { title: e.target.value })} /></Field>
                <Field label="Subtitle"><input className="input" value={s.subtitle} onChange={(e) => update(s.key, { subtitle: e.target.value })} /></Field>
              </div>
              {s.key === 'hero' && <HeroFields c={s.content} set={(c) => setContent(s.key, c)} />}
              {s.key === 'features' && <FeatureFields c={s.content} set={(c) => setContent(s.key, c)} />}
              {s.key === 'about' && <AboutFields c={s.content} set={(c) => setContent(s.key, c)} />}
              {s.key === 'contact' && <ContactFields c={s.content} set={(c) => setContent(s.key, c)} />}
              {s.key === 'plans' && (
                <div className="alert blue">
                  Plans come from <Link to="/admin/packages" className="link">&nbsp;Packages & Plans&nbsp;</Link> (price, features, "Most popular", "Show on website").
                  {!canSee('plans', 'landing') && <> The Plans module is currently <b>&nbsp;off for the website</b> in Modules, so this section is hidden.</>}
                </div>
              )}
              <div><button className="btn primary" onClick={() => save(s)}><Save size={15} />Save section</button></div>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

function ImageField({ label, value, onChange }) {
  const { fail } = useUi()
  const [busy, setBusy] = useState(false)
  const upload = async (file) => {
    if (!file) return
    if (file.size > 5 * 1024 * 1024) return fail(new Error('Image must be under 5 MB.'))
    setBusy(true)
    try {
      const path = `landing/${crypto.randomUUID()}.${file.name.split('.').pop()}`
      const { error } = await supabase.storage.from('site-assets').upload(path, file)
      if (error) throw error
      onChange(supabase.storage.from('site-assets').getPublicUrl(path).data.publicUrl)
    } catch (e) { fail(e) } finally { setBusy(false) }
  }
  return (
    <Field label={label} hint="JPG or PNG, landscape works best. Leave empty for the built-in artwork.">
      <div className="row">
        {value ? <img src={value} alt="" className="thumb" /> : <div className="thumb empty-thumb">No image</div>}
        <label className="btn sm" style={{ cursor: 'pointer' }}><Upload size={14} />{busy ? 'Uploading…' : 'Upload'}<input type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files[0])} /></label>
        {value && <button type="button" className="btn sm ghost" onClick={() => onChange('')}>Remove</button>}
      </div>
    </Field>
  )
}

function HeroFields({ c, set }) {
  return (
    <div className="grid2">
      <Field label="Badge text" hint="Small tag above the title"><input className="input" value={c.badge || ''} onChange={(e) => set({ badge: e.target.value })} /></Field>
      <Field label="Button text"><input className="input" value={c.button_text || ''} onChange={(e) => set({ button_text: e.target.value })} /></Field>
      <Field label="Button link" hint="#plans, #contact or a full URL"><input className="input" value={c.button_link || ''} onChange={(e) => set({ button_link: e.target.value })} /></Field>
      <ImageField label="Hero image" value={c.image_url} onChange={(v) => set({ image_url: v })} />
    </div>
  )
}

function FeatureFields({ c, set }) {
  const items = c.items || []
  const put = (i, change) => set({ items: items.map((x, j) => (j === i ? { ...x, ...change } : x)) })
  return (
    <div className="stack" style={{ gap: 10 }}>
      {items.map((it, i) => (
        <div key={i} className="feature-row">
          <select className="select" style={{ width: 150 }} value={it.icon} onChange={(e) => put(i, { icon: e.target.value })}>
            {FEATURE_ICONS.map((n) => <option key={n}>{n}</option>)}
          </select>
          <span className="stat-ic volt" style={{ width: 38, height: 38 }}><Icon name={it.icon} size={17} /></span>
          <input className="input" placeholder="Title" value={it.title} onChange={(e) => put(i, { title: e.target.value })} />
          <input className="input grow" placeholder="Short description" value={it.text} onChange={(e) => put(i, { text: e.target.value })} />
          <button className="act red" onClick={() => set({ items: items.filter((_, j) => j !== i) })} aria-label="Remove"><Trash2 size={15} /></button>
        </div>
      ))}
      <div><button className="btn sm" onClick={() => set({ items: [...items, { icon: 'Dumbbell', title: '', text: '' }] })}><Plus size={14} />Add feature</button></div>
    </div>
  )
}

function AboutFields({ c, set }) {
  const stats = c.stats || []
  const put = (i, change) => set({ stats: stats.map((x, j) => (j === i ? { ...x, ...change } : x)) })
  return (
    <div className="stack">
      <Field label="Story"><textarea className="input" rows={4} value={c.text || ''} onChange={(e) => set({ text: e.target.value })} /></Field>
      <ImageField label="About image" value={c.image_url} onChange={(v) => set({ image_url: v })} />
      <Field label="Highlight numbers">
        <div className="stack" style={{ gap: 8 }}>
          {stats.map((st, i) => (
            <div key={i} className="row">
              <input className="input" style={{ width: 140 }} placeholder="2,300+" value={st.value} onChange={(e) => put(i, { value: e.target.value })} />
              <input className="input grow" placeholder="Members" value={st.label} onChange={(e) => put(i, { label: e.target.value })} />
              <button className="act red" onClick={() => set({ stats: stats.filter((_, j) => j !== i) })} aria-label="Remove"><Trash2 size={15} /></button>
            </div>
          ))}
          <div><button className="btn sm" onClick={() => set({ stats: [...stats, { value: '', label: '' }] })}><Plus size={14} />Add number</button></div>
        </div>
      </Field>
    </div>
  )
}

function ContactFields({ c, set }) {
  const f = (k, label, hint) => <Field label={label} hint={hint}><input className="input" value={c[k] || ''} onChange={(e) => set({ [k]: e.target.value })} /></Field>
  return (
    <div className="grid2">
      {f('phone', 'Phone')}{f('email', 'Email')}
      {f('address', 'Address')}{f('hours', 'Opening hours')}
      {f('map_link', 'Google Maps link', 'Paste the "Share" link from Google Maps')}
      <div className="span2" style={{ borderTop: '1px dashed var(--line-2)', paddingTop: 14, marginTop: 4 }}>
        <b>Footer banner (the waving "Your first session is on us." band)</b>
        <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>The navbar's "Join now" button jumps to this banner. Leave empty to use the defaults shown.</div>
      </div>
      {f('cta_kicker', 'Small label', 'Default: Join now')}
      {f('cta_title', 'Headline', 'Default: Your first session is')}
      {f('cta_highlight', 'Stamped words', 'Default: on us.')}
      {f('cta_button', 'Call button text', 'Default: Call now')}
      {f('cta_phone', 'Call button phone number', 'Default: the phone above, else +91 98765 43210')}
    </div>
  )
}
