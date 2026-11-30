import { test, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import DietSheet from './DietSheet'

vi.mock('../lib/app', () => ({ useApp: () => ({ settings: { gym_name: 'My Fitness Club' } }) }))

test('diet sheet shows targets, meals and coach note', () => {
  const plan = {
    name: 'Lean Cut', goal: 'fat_loss', food_type: 'veg', calories: 1600, protein: 110, carbs: 160, fat: 50, water_l: 3,
    notes: 'No sugar', coach_note: 'Walk daily', start_date: '2026-12-01', review_date: '2026-12-29',
    meals: [{ name: 'Breakfast', time: '08:30', items: [{ food: 'Oats', qty: '50 g' }] }, { name: 'Dinner', time: '20:00', items: [{ food: 'Dal', qty: '1 bowl' }] }],
  }
  render(<DietSheet plan={plan} member={{ full_name: 'Raghav Jain' }} live />)
  expect(screen.getByText('Lean Cut')).toBeTruthy()
  expect(screen.getByText('1,600')).toBeTruthy()
  expect(screen.getByText('Raghav Jain')).toBeTruthy()
  expect(screen.getByText('8:30 AM')).toBeTruthy()
  expect(screen.getByText('50 g')).toBeTruthy()
  expect(screen.getByText('Walk daily')).toBeTruthy()
})
