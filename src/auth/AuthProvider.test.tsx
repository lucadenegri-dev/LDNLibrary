import { act, render, screen } from '@testing-library/react'
import { emptyDraft } from '../lib/booksRepo'
import { claimBooksCache, loadBooksCache, saveBooksCache } from '../lib/cache'
import type { Book } from '../lib/types'
import { AuthProvider, useAuth } from './AuthProvider'

type Listener = (event: string, session: { user: { id: string } } | null) => void
let listener: Listener = () => {}
const signOut = vi.fn().mockResolvedValue({ error: null })

vi.mock('../lib/supabase', () => ({
  getSupabase: () => ({
    auth: {
      onAuthStateChange: (callback: Listener) => {
        listener = callback
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
      signOut,
    },
  }),
}))

const books: Book[] = [
  { ...emptyDraft('2026-11-28'), id: 'b1', title: 'Uno', createdAt: 'c', updatedAt: 'u' },
]

function Probe() {
  const auth = useAuth()
  return (
    <>
      <span data-testid="status">{auth.status}</span>
      <button onClick={() => void auth.signOut()}>esci</button>
    </>
  )
}

const mount = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )

beforeEach(() => {
  claimBooksCache('u1')
  saveBooksCache(books)
})

test('sessione dello stesso utente: accesso e copia locale conservata', () => {
  mount()
  act(() => listener('INITIAL_SESSION', { user: { id: 'u1' } }))
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in')
  expect(loadBooksCache()).toEqual(books)
})

test('sessione scaduta o assente: la copia locale si cancella', () => {
  mount()
  act(() => listener('SIGNED_OUT', null))
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out')
  expect(loadBooksCache()).toBeNull()
})

test('accesso di un altro utente: la copia locale del precedente si cancella', () => {
  mount()
  act(() => listener('SIGNED_IN', { user: { id: 'u2' } }))
  expect(loadBooksCache()).toBeNull()
})

test('Esci cancella la copia locale', async () => {
  mount()
  act(() => listener('INITIAL_SESSION', { user: { id: 'u1' } }))
  await act(async () => screen.getByRole('button', { name: 'esci' }).click())
  expect(signOut).toHaveBeenCalled()
  expect(loadBooksCache()).toBeNull()
})
