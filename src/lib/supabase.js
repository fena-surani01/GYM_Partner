import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const isConfigured = Boolean(url && key)
export const supabase = isConfigured ? createClient(url, key) : null

// Throw on Supabase error so callers can use one try/catch.
export async function q(promise) {
  const { data, error } = await promise
  if (error) throw error
  return data
}

// Same as q, for queries made with { count: 'exact' }.
export async function qc(promise) {
  const { data, error, count } = await promise
  if (error) throw error
  return { data, count: count ?? 0 }
}

// Fetch every row past the 1000-row API cap. `make` returns a fresh query each call.
export async function fetchAll(make) {
  const out = []
  for (let from = 0; ; from += 1000) {
    const page = await q(make().range(from, from + 999))
    out.push(...page)
    if (page.length < 1000) return out
  }
}
