import { AUTH_STORAGE_KEY, hasStoredSession } from './supabase'

test('riconosce se sul dispositivo c’è ancora una sessione salvata', () => {
  expect(hasStoredSession()).toBe(false)
  localStorage.setItem(AUTH_STORAGE_KEY, '{"access_token":"x"}')
  expect(hasStoredSession()).toBe(true)
})
