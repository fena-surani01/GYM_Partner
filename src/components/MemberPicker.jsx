import { useEffect, useState } from 'react'
import { Search, X } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { Avatar, useDebounced } from './ui'

// Search-and-pick a member. value = member row or null.
export default function MemberPicker({ value, onChange }) {
  const [text, setText] = useState('')
  const [rows, setRows] = useState([])
  const term = useDebounced(text.trim(), 250)

  useEffect(() => {
    if (!term) return setRows([])
    const safe = term.replace(/[,()%]/g, '')
    const ors = [`full_name.ilike.%${safe}%`, `phone.ilike.%${safe}%`]
    if (/^\d+$/.test(safe)) ors.push(`member_no.eq.${safe}`)
    q(supabase.from('members').select('id, member_no, full_name, phone, photo_url, status').or(ors.join(',')).limit(6)).then(setRows).catch(() => setRows([]))
  }, [term])

  if (value) {
    return (
      <div className="summary-box row">
        <Avatar name={value.full_name} src={value.photo_url} size="sm" />
        <div className="grow"><b>{value.full_name}</b><div className="muted" style={{ fontSize: 12 }}>#{value.member_no} · {value.phone}</div></div>
        <button type="button" className="act" onClick={() => onChange(null)} aria-label="Change member"><X size={16} /></button>
      </div>
    )
  }
  return (
    <div style={{ position: 'relative' }}>
      <div className="searchbox"><Search size={16} /><input className="input" placeholder="Search member by name, phone or no." value={text} onChange={(e) => setText(e.target.value)} autoFocus /></div>
      {term && (
        <div className="dropdown">
          {rows.length === 0 ? <div className="dd-empty">No member found</div> : rows.map((m) => (
            <button type="button" key={m.id} className="dd-item" onClick={() => { onChange(m); setText('') }}>
              <Avatar name={m.full_name} src={m.photo_url} size="sm" />
              <div><b style={{ fontWeight: 600 }}>{m.full_name}</b><div className="muted" style={{ fontSize: 12 }}>#{m.member_no} · {m.phone}</div></div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
