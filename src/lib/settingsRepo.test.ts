import { getAppSettings, getGoogleBooksKey, setGoogleBooksKey } from './settingsRepo'

// Finto Supabase: registra quale tabella e quali operazioni vengono usate.
const calls: { table: string; op: string; args: unknown[] }[] = []
let result: { data: unknown; error: unknown; status: number }

vi.mock('./supabase', () => ({
  getSupabase: () => ({
    from: (table: string) => {
      const chain: Record<string, unknown> = {}
      for (const op of ['select', 'update', 'eq', 'maybeSingle']) {
        chain[op] = (...args: unknown[]) => {
          calls.push({ table, op, args })
          return chain
        }
      }
      chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve)
      return chain
    },
  }),
}))

beforeEach(() => {
  calls.length = 0
})

test('le impostazioni dell’app sono una sola riga condivisa: proprietario e chiave', async () => {
  result = { data: { owner_id: 'u1', google_books_key: 'CHIAVE' }, error: null, status: 200 }
  expect(await getAppSettings()).toEqual({ ownerId: 'u1', googleBooksKey: 'CHIAVE' })
  expect(calls[0]).toMatchObject({ table: 'app_settings', op: 'select' })
})

test('prima che il database sia aggiornato non c’è né proprietario né chiave, senza errori', async () => {
  result = { data: null, error: null, status: 200 }
  expect(await getAppSettings()).toEqual({ ownerId: null, googleBooksKey: '' })
  expect(await getGoogleBooksKey()).toBe('')
})

test('la chiave che tutti usano è quella condivisa', async () => {
  result = { data: { owner_id: 'u1', google_books_key: 'CHIAVE' }, error: null, status: 200 }
  expect(await getGoogleBooksKey()).toBe('CHIAVE')
})

test('salvare la chiave aggiorna la riga condivisa, senza spazi ai lati', async () => {
  result = { data: [{ google_books_key: 'NUOVA' }], error: null, status: 200 }
  await setGoogleBooksKey('  NUOVA ')
  expect(calls.find((c) => c.op === 'update')).toMatchObject({
    table: 'app_settings',
    args: [{ google_books_key: 'NUOVA' }],
  })
})

test('se il database non modifica nulla (non sei il proprietario) il salvataggio fallisce', async () => {
  result = { data: [], error: null, status: 200 }
  await expect(setGoogleBooksKey('NUOVA')).rejects.toMatchObject({ status: 403 })
})
