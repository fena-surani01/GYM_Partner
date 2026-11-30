import { CheckCircle2, AlertTriangle, XCircle, MinusCircle, User } from 'lucide-react'
import { expiryState } from '../lib/calc'

export function ExpiryBadge({ endDate, onDate, expiringDays }) {
  const { state, days } = expiryState(endDate, onDate, expiringDays)
  if (state === 'none') return <span className="badge gray"><MinusCircle size={13} />No plan</span>
  if (state === 'expired') return <span className="badge red"><XCircle size={13} />Expired {-days}d ago</span>
  if (state === 'expiring') return <span className="badge amber"><AlertTriangle size={13} />{days === 0 ? 'Expires today' : `Expires in ${days}d`}</span>
  return <span className="badge green"><CheckCircle2 size={13} />Active · {days}d left</span>
}

export function GenderIcon({ gender }) {
  return <span className={`g-${gender}`} title={gender}><User size={17} strokeWidth={2.4} /></span>
}

const INV = { pending: ['amber', 'Pending'], approved: ['green', 'Approved'], discontinued: ['red', 'Discontinued'] }
export function InvoiceStatus({ status }) {
  const [c, t] = INV[status] || ['gray', status]
  return <span className={`badge ${c}`}>{t}</span>
}

const CAT = { membership: ['violet', 'Membership'], store: ['blue', 'Store'], registration: ['orange', 'Registration'] }
export function CategoryBadge({ category }) {
  const [c, t] = CAT[category] || ['gray', category]
  return <span className={`badge ${c}`}>{t}</span>
}
