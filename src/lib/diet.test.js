import { test } from 'vitest'
import assert from 'node:assert/strict'
import { macroSplit, cleanMeals, nextMealIndex } from './diet.js'

test('macro split', () => {
  assert.deepEqual(macroSplit({ protein: 110, carbs: 160, fat: 50 }), { kcal: 1530, protein: 29, carbs: 42, fat: 29 })
  assert.deepEqual(macroSplit({}), { kcal: 0, protein: 0, carbs: 0, fat: 0 })
})

test('clean meals drops blanks and sorts by time', () => {
  const out = cleanMeals([
    { name: 'Dinner', time: '20:00', items: [{ food: ' Dal ', qty: '1 bowl' }, { food: '', qty: '' }] },
    { name: 'Empty', time: '10:00', items: [{ food: '', qty: '' }] },
    { name: 'Breakfast', time: '08:00', items: [{ food: 'Oats', qty: '' }] },
  ])
  assert.deepEqual(out.map((m) => m.name), ['Breakfast', 'Dinner'])
  assert.deepEqual(out[1].items, [{ food: 'Dal', qty: '1 bowl' }])
})

test('next meal', () => {
  const meals = [{ time: '08:00' }, { time: '13:30' }, { time: '20:00' }]
  assert.equal(nextMealIndex(meals, '07:00'), 0)
  assert.equal(nextMealIndex(meals, '13:30'), 1)
  assert.equal(nextMealIndex(meals, '21:00'), -1)
})
