// Diet plan helpers (pure; tested in diet.test.js).
export const GOALS = {
  fat_loss: { label: 'Fat loss', tone: 'ember' },
  muscle_gain: { label: 'Muscle gain', tone: 'volt' },
  maintain: { label: 'Maintain', tone: 'green' },
}
export const FOOD_TYPES = {
  veg: { label: 'Veg', color: '#2f8f3a' },
  eggetarian: { label: 'Eggetarian', color: '#c26a00' },
  non_veg: { label: 'Non-veg', color: '#b3261e' },
  jain: { label: 'Jain', color: '#2f8f3a' },
}

export const DEFAULT_MEALS = [
  { name: 'Early morning', time: '06:30' }, { name: 'Breakfast', time: '08:30' }, { name: 'Mid-morning', time: '11:00' },
  { name: 'Lunch', time: '13:30' }, { name: 'Evening snack', time: '17:00' }, { name: 'Dinner', time: '20:00' },
].map((m) => ({ ...m, items: [{ food: '', qty: '' }] }))

// kcal from macros (protein/carbs 4 kcal per g, fat 9) and each one's share of it, in %.
export function macroSplit({ protein = 0, carbs = 0, fat = 0 }) {
  const p = protein * 4, c = carbs * 4, f = fat * 9
  const kcal = p + c + f
  const pct = (x) => (kcal ? Math.round((x / kcal) * 100) : 0)
  return { kcal, protein: pct(p), carbs: pct(c), fat: pct(f) }
}

// Meals sorted by time, with empty items and empty meals dropped (what gets saved).
export function cleanMeals(meals) {
  return meals
    .map((m) => ({ name: m.name.trim(), time: m.time || '', items: m.items.map((i) => ({ food: i.food.trim(), qty: i.qty.trim() })).filter((i) => i.food) }))
    .filter((m) => m.name && m.items.length)
    .sort((a, b) => (a.time || '99').localeCompare(b.time || '99'))
}

// Index of the next meal at or after 'HH:MM' (meals sorted by time); -1 once the day's meals are over.
export function nextMealIndex(meals, now) {
  return meals.findIndex((m) => m.time && m.time >= now)
}

