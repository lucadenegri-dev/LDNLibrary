import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeAuth, renderScreen } from '../test-utils'
import Login from './Login'

async function fillAndSubmit() {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email'), 'io@example.com')
  await user.type(screen.getByLabelText('Password'), 'segreta')
  await user.click(screen.getByRole('button', { name: 'Accedi' }))
}

test('accesso riuscito chiama signIn con email e password', async () => {
  const auth = fakeAuth({ status: 'signed-out', userId: null })
  renderScreen(<Login />, { auth })
  await fillAndSubmit()
  expect(auth.signIn).toHaveBeenCalledWith('io@example.com', 'segreta')
})

test('credenziali sbagliate mostra il messaggio', async () => {
  const auth = fakeAuth({
    status: 'signed-out',
    userId: null,
    signIn: vi.fn().mockRejectedValue({ status: 400, code: 'invalid_credentials' }),
  })
  renderScreen(<Login />, { auth })
  await fillAndSubmit()
  expect(await screen.findByRole('alert')).toHaveTextContent('Email o password non corretti.')
})

test('database irraggiungibile mostra un messaggio diverso dalle credenziali sbagliate', async () => {
  const auth = fakeAuth({
    status: 'signed-out',
    userId: null,
    signIn: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
  })
  renderScreen(<Login />, { auth })
  await fillAndSubmit()
  expect(await screen.findByRole('alert')).toHaveTextContent('Non riesco a raggiungere il database.')
})

test('durante l’invio il bottone è disattivato', async () => {
  let finish: () => void = () => {}
  const auth = fakeAuth({
    status: 'signed-out',
    userId: null,
    signIn: vi.fn().mockReturnValue(new Promise<void>((resolve) => (finish = resolve))),
  })
  renderScreen(<Login />, { auth })
  await fillAndSubmit()
  expect(screen.getByRole('button', { name: /Accedi|Accesso/ })).toBeDisabled()
  finish()
  await waitFor(() => expect(screen.getByRole('button', { name: 'Accedi' })).toBeEnabled())
})

test('i campi permettono al telefono di proporre le credenziali salvate', () => {
  renderScreen(<Login />, { auth: fakeAuth({ status: 'signed-out', userId: null }) })
  expect(screen.getByLabelText('Email')).toHaveAttribute('autocomplete', 'username')
  expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'current-password')
})

test('la schermata di accesso porta il nome dell’app', () => {
  renderScreen(<Login />, { auth: fakeAuth({ status: 'signed-out', userId: null }) })
  expect(screen.getByRole('heading', { name: 'Diario di lettura' })).toBeInTheDocument()
})
