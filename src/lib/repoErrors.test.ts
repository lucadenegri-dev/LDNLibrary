import { createBook, deleteBook, emptyDraft, getBook, listBooks, updateBook } from './booksRepo'
import { classifyError } from './errors'
import { addInvite, listInvites, removeInvite } from './invitesRepo'
import { getAppSettings, getGoogleBooksKey, setGoogleBooksKey } from './settingsRepo'

// Una risposta di errore come la restituisce supabase-js: lo stato HTTP sta accanto all'errore, non dentro.
let result: { data: unknown; error: unknown; status: number }

function builder(): Record<string, unknown> {
  const chain: Record<string, unknown> = {}
  for (const method of ['select', 'order', 'eq', 'insert', 'update', 'delete', 'upsert', 'maybeSingle', 'single']) {
    chain[method] = () => chain
  }
  chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve)
  return chain
}

vi.mock('./supabase', () => ({
  COVERS_BUCKET: 'covers',
  getSupabase: () => ({
    from: () => builder(),
    storage: { from: () => ({ remove: vi.fn() }) },
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
  }),
}))

const paused = () => {
  result = { data: null, error: { message: 'Project paused', code: '' }, status: 540 }
}

test.each([
  ['listBooks', () => listBooks()],
  ['getBook', () => getBook('b1')],
  ['createBook', () => createBook(emptyDraft('2026-11-28'))],
  ['updateBook', () => updateBook('b1', emptyDraft('2026-11-28'))],
  ['deleteBook', () => deleteBook('b1')],
  ['getGoogleBooksKey', () => getGoogleBooksKey()],
  ['getAppSettings', () => getAppSettings()],
  ['setGoogleBooksKey', () => setGoogleBooksKey('K')],
  ['listInvites', () => listInvites()],
  ['addInvite', () => addInvite('amica@example.com')],
  ['removeInvite', () => removeInvite('amica@example.com')],
])('%s: l’errore porta con sé lo stato HTTP, così il progetto in pausa viene riconosciuto', async (_name, call) => {
  paused()
  const error = await call().then(
    () => null,
    (err: unknown) => err,
  )
  expect(error).toMatchObject({ status: 540, message: 'Project paused' })
  expect(classifyError(error, true)).toBe('unreachable')
})

test('sessione rifiutata dal database (401) viene riconosciuta come sessione scaduta', async () => {
  result = { data: null, error: { message: 'no' }, status: 401 }
  const error = await listBooks().catch((err: unknown) => err)
  expect(classifyError(error, true)).toBe('auth')
})
