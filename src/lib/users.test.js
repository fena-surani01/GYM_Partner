import { test, expect } from 'vitest'
import { usernameFor } from './users.js'

test('member usernames are valid and unique per member number', () => {
  expect(usernameFor('Rahul Shah', 23)).toBe('rahul.shah23')
  expect(usernameFor('  Bhatt Priyanka  Sureshbhai ', 2363)).toBe('bhatt.priyanka.sureshb2363')
  expect(usernameFor('!!!', 7)).toBe('member7')
  expect(usernameFor('Hayaan Dharmeshkumar Patel', 2367)).toMatch(/^[a-z0-9._-]{3,30}$/)
})
