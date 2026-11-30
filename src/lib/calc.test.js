import { test, expect } from 'vitest'
import assert from 'node:assert/strict'
import { receivable, exGst, expiryState, membershipDates, buildPnl, parseCsv, toCsv, daysBetween, addDays } from './calc.js'

test('GST receivable matches reference invoices', () => {
  assert.equal(receivable(12711.86, 0, 0, 18), 15000)
  assert.equal(receivable(15000, 6525.42, 0, 18), 10000)
  assert.equal(receivable(60169.49), 71000)
  assert.equal(receivable(100, 200), 0)
  assert.equal(exGst(8000), 6779.66)
})

test('expiry state', () => {
  assert.deepEqual(expiryState('2026-08-18', '2026-08-13', 7), { state: 'expiring', days: 5 })
  assert.deepEqual(expiryState('2026-09-06', '2026-08-13', 7), { state: 'active', days: 24 })
  assert.equal(expiryState('2026-08-12', '2026-08-13').state, 'expired')
  assert.equal(expiryState(null, '2026-08-13').state, 'none')
  assert.equal(daysBetween('2026-08-13', '2027-03-08'), 207)
})

test('membership dates: new vs renewal', () => {
  assert.deepEqual(membershipDates(30, '2026-08-13', null), { start: '2026-08-13', end: '2026-09-11' })
  assert.deepEqual(membershipDates(30, '2026-08-13', '2026-08-20'), { start: '2026-08-21', end: '2026-09-19' })
  assert.deepEqual(membershipDates(30, '2026-08-13', '2026-08-01'), { start: '2026-08-13', end: '2026-09-11' })
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
})

test('P&L grouping, profit and rank', () => {
  const r = buildPnl(
    [
      { paid_on: '2026-06-05', amount: 1506000, source: 'New Membership (Basic)' },
      { paid_on: '2026-01-10', amount: 938300, source: 'Renewed (PT)' },
    ],
    [{ expense_date: '2026-06-20', amount: 154618 }],
    [{ invoice_date: '2026-06-02', remaining: 500 }],
  )
  assert.equal(r.months[5].profit, 1351382)
  assert.equal(r.months[5].rank, 1)
  assert.equal(r.months[0].rank, 2)
  assert.equal(r.months[3].rank, undefined)
  assert.equal(r.grid['Renewed (PT)'][0], 938300)
  assert.deepEqual(r.totals, { collection: 2444300, expense: 154618, remaining: 500, profit: 2289682 })
})

test('CSV round trip', () => {
  const rows = [{ a: 'x, "y"', b: 'line\nbreak' }]
  const csv = toCsv(rows, [{ label: 'A', value: (r) => r.a }, { label: 'B', value: (r) => r.b }])
  assert.deepEqual(parseCsv(csv), [{ a: 'x, "y"', b: 'line\nbreak' }])
})

test('password rules', async () => {
  const { passwordProblem } = await import('./calc.js')
  assert.ok(passwordProblem('short1'))
  assert.ok(passwordProblem('onlyletters'))
  assert.equal(passwordProblem('Gym@12345'), '')
})

test('visit streak', async () => {
  const { visitStreak } = await import('./calc.js')
  assert.equal(visitStreak(['2026-08-13', '2026-08-12', '2026-08-11', '2026-08-09'], '2026-08-13'), 3)
  assert.equal(visitStreak(['2026-08-12', '2026-08-11'], '2026-08-13'), 2)
  assert.equal(visitStreak(['2026-08-10'], '2026-08-13'), 0)
})

test('greeting fits the time of day and is stable within it', async () => {
  const { greeting } = await import('./calc.js')
  const late = greeting(new Date(2026, 10, 30, 2, 0), 'Fena')
  expect(['Burning the midnight oil, Fena?', 'Still up, Fena?', 'Night owl mode, Fena', 'Quiet hours, Fena']).toContain(late)
  expect(greeting(new Date(2026, 10, 30, 13, 5), 'Fena')).toBe(greeting(new Date(2026, 10, 30, 16, 59), 'Fena'))
  expect(greeting(new Date(2026, 10, 30, 19, 0))).not.toMatch(/morning|\{n\}|, $/)
  const seen = new Set(Array.from({ length: 14 }, (_, d) => greeting(new Date(2026, 10, d + 1, 10, 0), 'A')))
  expect(seen.size).toBeGreaterThan(2) // varies across days
})

test('stay length', async () => {
  const { stayLength } = await import('./calc.js')
  expect(stayLength('06:30:00', '07:55:10')).toBe('1h 25m')
  expect(stayLength('18:05', '18:45')).toBe('40m')
  expect(stayLength('10:00', '09:00')).toBe('0m')
})

test('visit minutes: closed, open today, open old day', async () => {
  const { visitMinutes, fmtMinutes } = await import('./calc.js')
  expect(visitMinutes({ punch_date: '2026-11-30', punch_time: '06:00', punch_out: '07:30' }, '2026-11-30', '12:00:00')).toBe(90)
  expect(visitMinutes({ punch_date: '2026-11-30', punch_time: '11:15', punch_out: null }, '2026-11-30', '12:00:00')).toBe(45)
  expect(visitMinutes({ punch_date: '2026-11-29', punch_time: '11:15', punch_out: null }, '2026-11-30', '12:00:00')).toBe(0)
  expect(fmtMinutes(125)).toBe('2h 5m')
})
