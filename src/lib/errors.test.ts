import { classifyError, problemMessage } from './errors'

test('classificazione', () => {
  expect(classifyError(new TypeError('Failed to fetch'), false)).toBe('offline')
  expect(classifyError(new Error('boh'), false)).toBe('offline')
  expect(classifyError(new TypeError('Failed to fetch'), true)).toBe('unreachable')
  expect(classifyError({ status: 540 }, true)).toBe('unreachable')
  expect(classifyError({ status: 503 }, true)).toBe('unreachable')
  expect(classifyError({ status: 401 }, true)).toBe('auth')
  expect(classifyError(new Error('boh'), true)).toBe('other')
  expect(classifyError(null, true)).toBe('other')
})

test('errore di rete come lo riporta Supabase', () => {
  // supabase-js non lancia TypeError: restituisce un oggetto con il messaggio dentro.
  expect(classifyError({ message: 'TypeError: Failed to fetch', details: '' }, true)).toBe(
    'unreachable',
  )
  expect(classifyError({ message: 'TypeError: Load failed' }, true)).toBe('unreachable')
  expect(classifyError({ message: 'JWT expired', code: 'PGRST301' }, true)).toBe('auth')
})

test('messaggi', () => {
  expect(problemMessage('offline')).toBe(
    "Sei senza connessione. Vedi l'ultimo elenco salvato; per aggiungere o modificare serve la rete.",
  )
  expect(problemMessage('unreachable')).toBe(
    'Non riesco a raggiungere il database. Se non usi l\'app da tempo potrebbe essere in pausa: riattivalo dal pannello Supabase.',
  )
  expect(problemMessage('auth')).toBe('Sessione scaduta. Accedi di nuovo.')
  expect(problemMessage('other')).toBe('Qualcosa non ha funzionato. Riprova.')
})
