import { act, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { emptyDraft } from '../lib/booksRepo'
import { claimBooksCache, loadBooksCache, saveBooksCache } from '../lib/cache'
import type { Book } from '../lib/types'
import { AuthProvider, useAuth } from './AuthProvider'

type Listener = (event: string, session: { user: { id: string } } | null) => void
let listener: Listener = () => {}
const signOut = vi.fn().mockResolvedValue({ error: null })
const signUp = vi.fn()
const updateUser = vi.fn()
let storedSession = false

vi.mock('../lib/supabase', () => ({
  hasStoredSession: () => storedSession,
  getSupabase: () => ({
    auth: {
      onAuthStateChange: (callback: Listener) => {
        listener = callback
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
      signOut,
      signUp,
      updateUser,
    },
  }),
}))

const books: Book[] = [
  { ...emptyDraft('2026-11-28'), id: 'b1', title: 'Uno', createdAt: 'c', updatedAt: 'u' },
]

function Probe() {
  const auth = useAuth()
  const [outcome, setOutcome] = useState('')
  const run = (action: () => Promise<unknown>) => () =>
    void action().then(
      (value) => setOutcome(String(value ?? 'ok')),
      (error: { code?: string }) => setOutcome('errore ' + (error.code ?? '')),
    )
  return (
    <>
      <span data-testid="status">{auth.status}</span>
      <span data-testid="outcome">{outcome}</span>
      <button onClick={() => void auth.signOut()}>esci</button>
      <button onClick={run(() => auth.signUp('amica@example.com', 'una-password'))}>registra</button>
      <button onClick={run(() => auth.changePassword('nuova-password'))}>cambia</button>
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
  storedSession = false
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

test('sessione non verificabile (senza rete il rinnovo fallisce): resta dentro con l’elenco salvato', () => {
  // Supabase comunica "nessuna sessione" ma la conserva sul dispositivo: non è un'uscita.
  storedSession = true
  mount()
  act(() => listener('INITIAL_SESSION', null))
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in')
  expect(loadBooksCache()).toEqual(books)
})

test('uscita vera: fuori anche se sul dispositivo resta qualcosa', () => {
  storedSession = true
  mount()
  act(() => listener('SIGNED_OUT', null))
  expect(screen.getByTestId('status')).toHaveTextContent('signed-out')
  expect(loadBooksCache()).toBeNull()
})

test('se il dispositivo ricorda un accesso mostra subito l’app, senza aspettare la rete', () => {
  storedSession = true
  mount()
  expect(screen.getByTestId('status')).toHaveTextContent('signed-in')
})

test('senza alcun accesso ricordato aspetta la risposta di Supabase', () => {
  claimBooksCache(null)
  mount()
  expect(screen.getByTestId('status')).toHaveTextContent('loading')
})

test('copia locale senza sessione salvata: non mostra nulla prima della risposta di Supabase', () => {
  storedSession = false
  mount()
  expect(screen.getByTestId('status')).toHaveTextContent('loading')
})

describe('registrazione e cambio password', () => {
  const outcome = () => screen.getByTestId('outcome').textContent

  test('registrazione riuscita con sessione: si è dentro', async () => {
    signUp.mockResolvedValue({ data: { session: { user: { id: 'u9' } } }, error: null })
    mount()
    await act(async () => screen.getByRole('button', { name: 'registra' }).click())
    expect(signUp).toHaveBeenCalledWith({ email: 'amica@example.com', password: 'una-password' })
    expect(outcome()).toBe('signed-in')
  })

  test('registrazione senza sessione: serve la conferma via email', async () => {
    signUp.mockResolvedValue({ data: { session: null, user: { id: 'u9' } }, error: null })
    mount()
    await act(async () => screen.getByRole('button', { name: 'registra' }).click())
    expect(outcome()).toBe('needs-confirmation')
  })

  test('registrazione rifiutata: l’errore arriva a chi ha chiamato', async () => {
    signUp.mockResolvedValue({ data: { session: null }, error: { code: 'signup_disabled', status: 422 } })
    mount()
    await act(async () => screen.getByRole('button', { name: 'registra' }).click())
    expect(outcome()).toBe('errore signup_disabled')
  })

  test('cambio password', async () => {
    updateUser.mockResolvedValue({ data: {}, error: null })
    mount()
    await act(async () => screen.getByRole('button', { name: 'cambia' }).click())
    expect(updateUser).toHaveBeenCalledWith({ password: 'nuova-password' })
    expect(outcome()).toBe('ok')
  })

  test('cambio password rifiutato: l’errore arriva a chi ha chiamato', async () => {
    updateUser.mockResolvedValue({ data: null, error: { code: 'same_password', status: 422 } })
    mount()
    await act(async () => screen.getByRole('button', { name: 'cambia' }).click())
    expect(outcome()).toBe('errore same_password')
  })
})
