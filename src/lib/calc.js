// Pure helpers: money, dates, GST, membership status, P&L grouping, CSV.

const inrFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const inr2Fmt = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const inr = (n) => '₹' + inrFmt.format(Number(n) || 0)
export const inr2 = (n) => inr2Fmt.format(Number(n) || 0)

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

// Receivable = (price - discount - past credit) * (1 + GST%), whole rupees. Same formula as the DB column.
export function receivable(price, discount = 0, pastCredit = 0, gstPercent = 18) {
  const base = Math.max(Number(price) - Number(discount) - Number(pastCredit), 0)
  return Math.round(base * (1 + Number(gstPercent) / 100))
}

// Price ex-GST from a GST-inclusive amount (15000 -> 12711.86).
export const exGst = (inclusive, gstPercent = 18) => round2(Number(inclusive) / (1 + Number(gstPercent) / 100))

// Local-date ISO string (YYYY-MM-DD), not UTC.
export function isoDate(d = new Date()) {
  const z = (x) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

export function nowTime(d = new Date()) {
  const z = (x) => String(x).padStart(2, '0')
  return `${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`
}

const parse = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(iso, days) {
  const d = parse(iso)
  d.setDate(d.getDate() + days)
  return isoDate(d)
}

export const daysBetween = (fromIso, toIso) => Math.round((parse(toIso) - parse(fromIso)) / 86400000)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function fmtDate(iso) {
  if (!iso) return '—'
  const d = parse(iso)
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

export function fmtTime(t) {
  if (!t) return '—'
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

export const monthLabel = (i) => MONTHS[i]

// Membership state on a given day.
export function expiryState(endDate, onDate, expiringDays = 7) {
  if (!endDate) return { state: 'none', days: null }
  const days = daysBetween(onDate, endDate)
  if (days < 0) return { state: 'expired', days }
  if (days <= expiringDays) return { state: 'expiring', days }
  return { state: 'active', days }
}

// Next membership dates: renewals start the day after the current one ends (if still running).
export function membershipDates(durationDays, today, currentEnd) {
  const start = currentEnd && currentEnd >= today ? addDays(currentEnd, 1) : today
  return { start, end: addDays(start, durationDays - 1) }
}

export const PNL_SOURCES = [
  'New Membership (Basic)', 'New Membership (PT)',
  'Renewed (Basic)', 'Renewed (PT)',
  'Upgraded (Basic)', 'Upgraded (PT)',
  'Store Sales', 'Registration Fees',
]

// Build the yearly P&L: months[0..11] with collection/expense/remaining/profit/rank, plus source x month grid.
export function buildPnl(collections, expenses, invoices) {
  const months = Array.from({ length: 12 }, (_, i) => ({ month: i, collection: 0, expense: 0, remaining: 0 }))
  const grid = Object.fromEntries(PNL_SOURCES.map((s) => [s, Array(12).fill(0)]))
  const m = (iso) => Number(String(iso).slice(5, 7)) - 1

  for (const c of collections) {
    months[m(c.paid_on)].collection += Number(c.amount)
    ;(grid[c.source] ||= Array(12).fill(0))[m(c.paid_on)] += Number(c.amount)
  }
  for (const e of expenses) months[m(e.expense_date)].expense += Number(e.amount)
  for (const i of invoices) months[m(i.invoice_date)].remaining += Number(i.remaining)

  for (const x of months) {
    x.collection = round2(x.collection)
    x.expense = round2(x.expense)
    x.remaining = round2(x.remaining)
    x.profit = round2(x.collection - x.expense)
    x.hasData = x.collection > 0 || x.expense > 0 || x.remaining > 0
  }
  const ranked = months.filter((x) => x.hasData).sort((a, b) => b.profit - a.profit)
  ranked.forEach((x, i) => (x.rank = i + 1))

  const sum = (k) => round2(months.reduce((s, x) => s + x[k], 0))
  const totals = { collection: sum('collection'), expense: sum('expense'), remaining: sum('remaining') }
  totals.profit = round2(totals.collection - totals.expense)
  return { months, grid, totals }
}

// CSV with quoting.
export function toCsv(rows, columns) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [columns.map((c) => esc(c.label)).join(','), ...rows.map((r) => columns.map((c) => esc(c.value(r))).join(','))].join('\n')
}

// Minimal CSV parser (handles quotes, commas and newlines inside quotes).
export function parseCsv(text) {
  const rows = []
  let row = [], cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some((c) => c.trim() !== '')) rows.push(row)
      row = []
    } else cell += ch
  }
  row.push(cell)
  if (row.some((c) => c.trim() !== '')) rows.push(row)
  const [head = [], ...body] = rows
  const keys = head.map((h) => h.trim().toLowerCase())
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])))
}

export function downloadFile(name, text, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  URL.revokeObjectURL(url)
}

export const initials = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('')

// Returns an error message, or '' if the password is strong enough.
export function passwordProblem(pw) {
  if (pw.length < 8) return 'Password must be at least 8 characters.'
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password must contain a letter and a number.'
  return ''
}

// Consecutive visit days ending today (or yesterday, so a streak isn't lost before today's workout).
export function visitStreak(dates, today) {
  const set = new Set(dates)
  let day = set.has(today) ? today : addDays(today, -1)
  let n = 0
  while (set.has(day)) { n++; day = addDays(day, -1) }
  return n
}

// Friendly greeting that fits the time and weekday. "{n}" becomes ", Name" (or nothing).
// Same phrase for the whole part of the day (no flicker), different across days and parts of the day.
const GREETINGS = {
  lateNight: ['Burning the midnight oil{n}?', 'Still up{n}?', 'Night owl mode{n}', 'Quiet hours{n}'],
  early: ['Rise and grind{n}', 'Early bird gets the gains{n}', 'Good morning{n}', 'Up before the alarm{n}?'],
  morning: ['Good morning{n}', "Let's make it count{n}", 'Fresh start{n}', 'Morning, champ{n}'],
  afternoon: ['Good afternoon{n}', 'Afternoon hustle{n}', 'Keep the momentum{n}', 'Halfway there{n}'],
  evening: ['Good evening{n}', 'Evening rush is on{n}', 'Peak hours ahead{n}', 'Prime time{n}'],
  night: ['Winding down{n}?', 'Good evening{n}', 'Last sets of the day{n}', 'Almost closing time{n}'],
}
const DAY_SPECIALS = {
  0: ['Happy Sunday{n}', 'Sunday reset{n}'], 1: ['Happy Monday{n}', 'New week, new PRs{n}'], 2: ['Happy Tuesday{n}'],
  3: ['Happy Wednesday{n}', 'Hump day{n}'], 4: ['Happy Thursday{n}'], 5: ['Happy Friday{n}', 'Friday energy{n}'], 6: ['Happy Saturday{n}', 'Weekend warriors{n}'],
}
export function greeting(date = new Date(), name = '') {
  const h = date.getHours()
  const band = h < 5 ? 'lateNight' : h < 9 ? 'early' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night'
  const daytime = band === 'early' || band === 'morning' || band === 'afternoon'
  const pool = daytime ? [...GREETINGS[band], ...DAY_SPECIALS[date.getDay()]] : GREETINGS[band]
  const seed = [...`${isoDate(date)}-${band}`].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7)
  return pool[seed % pool.length].replace('{n}', name ? `, ${name}` : '')
}

// Time spent between two "HH:MM[:SS]" times on the same day, e.g. "1h 25m".
export const stayLength = (inTime, outTime) => fmtMinutes(stayMinutes(inTime, outTime))

const toMins = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m }
export const stayMinutes = (inTime, outTime) => Math.max(toMins(outTime) - toMins(inTime), 0)
export const fmtMinutes = (d) => (d >= 60 ? `${Math.floor(d / 60)}h ${d % 60}m` : `${d}m`)

// Minutes spent in the gym per visit; an open visit today counts up to "now" (HH:MM:SS).
export const visitMinutes = (v, today, now) => (v.punch_out ? stayMinutes(v.punch_time, v.punch_out) : v.punch_date === today ? stayMinutes(v.punch_time, now) : 0)
