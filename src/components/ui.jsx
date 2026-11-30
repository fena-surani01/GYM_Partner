import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { X, CheckCircle2, AlertTriangle, XCircle, ChevronLeft, ChevronRight, Inbox } from 'lucide-react'
import { initials } from '../lib/calc'

/* ---------- toast + confirm ---------- */
const UiCtx = createContext(null)
export const useUi = () => useContext(UiCtx)

export function UiProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [confirmState, setConfirmState] = useState(null)

  const toast = useCallback((msg, type = 'success', ms = 3800) => {
    const id = Math.random()
    setToasts((t) => [...t, { id, msg, type }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ms)
  }, [])

  // Show error message from Supabase/JS error.
  const fail = useCallback((err) => {
    console.error(err)
    const m = err?.message || String(err)
    toast(/duplicate key.*phone/i.test(m) ? 'A member with this phone number already exists.'
      : /duplicate key.*bio_id/i.test(m) ? 'This Bio ID is already assigned to another member.'
      : m, 'error')
  }, [toast])

  const confirm = useCallback((opts) => new Promise((resolve) => setConfirmState({ ...opts, resolve })), [])
  const close = (v) => { confirmState?.resolve(v); setConfirmState(null) }

  const Icon = { success: CheckCircle2, error: XCircle, warn: AlertTriangle }
  const value = useMemo(() => ({ toast, fail, confirm }), [toast, fail, confirm]) // stable, so pages can depend on it
  return (
    <UiCtx.Provider value={value}>
      {children}
      <div className="toasts">
        {toasts.map((t) => {
          const I = Icon[t.type]
          return <div key={t.id} className={`toast ${t.type}`}><I size={18} />{t.msg}</div>
        })}
      </div>
      {confirmState && (
        <Modal title={confirmState.title || 'Are you sure?'} onClose={() => close(false)}
          footer={<>
            <button className="btn" onClick={() => close(false)}>Cancel</button>
            <button className={`btn ${confirmState.danger ? 'danger solid' : 'primary'}`} onClick={() => close(true)} autoFocus>
              {confirmState.okText || 'Confirm'}
            </button>
          </>}>
          <p style={{ margin: 0, lineHeight: 1.6 }} className="muted">{confirmState.message}</p>
        </Modal>
      )}
    </UiCtx.Provider>
  )
}

/* ---------- modal ---------- */
export function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="act" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  )
}

/* ---------- avatar ---------- */
const COLORS = ['#12291f', '#c8613f', '#2e5bd8', '#2f8f3a', '#6b46c1', '#c26a00', '#d63b84', '#0f766e']
export function Avatar({ name = '', src, size = '', status, inside }) {
  const color = COLORS[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % COLORS.length]
  return (
    <span className={`avatar ${size} ${inside ? 'in' : ''}`} style={{ background: src ? '#eef1f5' : color }} title={inside ? 'In the gym now' : undefined}>
      {src ? <img src={src} alt="" className={`avatar ${size}`} /> : initials(name)}
      {inside && <i className="in-tag">IN</i>}
      {status && !inside && <i className="status-dot" style={{ background: status === 'active' ? 'var(--green)' : 'var(--faint)' }} />}
    </span>
  )
}

/* ---------- table helpers ---------- */
export function PageSize({ value, onChange }) {
  return (
    <label className="row muted" style={{ gap: 8, fontSize: 13 }}>
      Show
      <select className="select sm" style={{ width: 76 }} value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {[10, 25, 50, 100].map((n) => <option key={n}>{n}</option>)}
      </select>
      rows
    </label>
  )
}

export function Pager({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total ? (page - 1) * pageSize + 1 : 0
  const to = Math.min(page * pageSize, total)
  const nums = []
  for (let p = Math.max(1, page - 2); p <= Math.min(pages, page + 2); p++) nums.push(p)
  return (
    <div className="table-foot">
      <span>Showing <b>{from}</b>–<b>{to}</b> of <b>{total.toLocaleString('en-IN')}</b> entries</span>
      <div className="pager">
        <button disabled={page === 1} onClick={() => onPage(1)}>First</button>
        <button disabled={page === 1} onClick={() => onPage(page - 1)} aria-label="Previous"><ChevronLeft size={15} /></button>
        {nums.map((p) => <button key={p} className={p === page ? 'on' : ''} onClick={() => onPage(p)}>{p}</button>)}
        <button disabled={page === pages} onClick={() => onPage(page + 1)} aria-label="Next"><ChevronRight size={15} /></button>
        <button disabled={page === pages} onClick={() => onPage(pages)}>Last</button>
      </div>
    </div>
  )
}

export function EmptyRow({ cols, loading, text = 'No records found' }) {
  return (
    <tr>
      <td colSpan={cols} className="empty">
        {loading ? <GymLoader small /> : <><Inbox size={30} /><div>{text}</div></>}
      </td>
    </tr>
  )
}

export function Field({ label, hint, children, className = '' }) {
  return (
    <div className={`field ${className}`}>
      {label && <label>{label}</label>}
      {children}
      {hint && <span className="hint">{hint}</span>}
    </div>
  )
}

// Gym-themed loader: a barbell being lifted, with rotating gym lines.
const LOADING_LINES = ['Warming up…', 'Loading the plates…', 'Chalking up…', 'Counting reps…', 'Spotting you…', 'One more rep…', 'Hydrating…', 'Racking the weights…']
export function GymLoader({ text, small }) {
  const [i, setI] = useState(() => Math.floor(Math.random() * LOADING_LINES.length))
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % LOADING_LINES.length), 1300)
    return () => clearInterval(t)
  }, [])
  return (
    <div className={`gym-loader ${small ? 'small' : ''}`} role="status" aria-live="polite">
      <svg viewBox="0 0 140 70" className="gl-svg" aria-hidden="true">
        <ellipse className="gl-shadow" cx="70" cy="64" rx="44" ry="4" />
        <g className="gl-bar">
          <rect x="18" y="31" width="104" height="5" rx="2.5" className="gl-pole" />
          <rect x="14" y="16" width="10" height="35" rx="3" className="gl-plate" />
          <rect x="25" y="21" width="7" height="25" rx="2" className="gl-plate2" />
          <rect x="116" y="16" width="10" height="35" rx="3" className="gl-plate" />
          <rect x="108" y="21" width="7" height="25" rx="2" className="gl-plate2" />
        </g>
      </svg>
      <span key={i} className="gl-text">{text || LOADING_LINES[i]}</span>
    </div>
  )
}

export function Spinner() {
  return <GymLoader />
}

// Debounced value for search inputs.
export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}
