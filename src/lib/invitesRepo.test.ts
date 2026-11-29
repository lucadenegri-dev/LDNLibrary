import { addInvite, listInvites, normalizeEmail, removeInvite } from './invitesRepo'

const calls: { table: string; op: string; args: unknown[] }[] = []
let result: { data: unknown; error: unknown; status: number }

vi.mock('./supabase', () => ({
  getSupabase: () => ({
    from: (table: string) => {
      const chain: Record<string, unknown> = {}
      for (const op of ['select', 'insert', 'delete', 'eq', 'order']) {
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
  result = { data: [], error: null, status: 200 }
})

test('le email si confrontano in minuscolo e senza spazi', () => {
  expect(normalizeEmail('  Amica@Example.COM ')).toBe('amica@example.com')
  expect(normalizeEmail('non una email')).toBeNull()
  expect(normalizeEmail('a@b')).toBeNull()
  expect(normalizeEmail('')).toBeNull()
})

test('elenco degli invitati', async () => {
  result = { data: [{ email: 'a@example.com' }, { email: 'b@example.com' }], error: null, status: 200 }
  expect(await listInvites()).toEqual(['a@example.com', 'b@example.com'])
  expect(calls[0]).toMatchObject({ table: 'invites', op: 'select' })
})

test('invitare salva l’email ripulita', async () => {
  await addInvite('  Amica@Example.COM ')
  expect(calls.find((c) => c.op === 'insert')).toMatchObject({
    table: 'invites',
    args: [{ email: 'amica@example.com' }],
  })
})

test('un testo che non è un’email non viene salvato', async () => {
  await expect(addInvite('amica')).rejects.toMatchObject({ kind: 'invalid-email' })
  expect(calls).toHaveLength(0)
})

test('email già invitata: errore riconoscibile', async () => {
  result = { data: null, error: { code: '23505', message: 'duplicate key' }, status: 409 }
  await expect(addInvite('amica@example.com')).rejects.toMatchObject({ kind: 'already-invited' })
})

test('togliere un invito', async () => {
  await removeInvite('Amica@example.com')
  expect(calls.find((c) => c.op === 'delete')).toMatchObject({ table: 'invites' })
  expect(calls.find((c) => c.op === 'eq')).toMatchObject({ args: ['email', 'amica@example.com'] })
})
