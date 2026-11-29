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

describe('creazione di un account', () => {
  const signedOut = (patch = {}) => fakeAuth({ status: 'signed-out', userId: null, ...patch })

  async function register(password = 'una-password-lunga') {
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Crea un account' }))
    await user.type(screen.getByLabelText('Email'), ' Amica@Example.com ')
    await user.type(screen.getByLabelText('Password'), password)
    await user.click(screen.getByRole('button', { name: 'Crea account' }))
    return user
  }

  test('si passa alla registrazione e si torna all’accesso', async () => {
    renderScreen(<Login />, { auth: signedOut() })
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Crea un account' }))
    expect(screen.getByRole('button', { name: 'Crea account' })).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'new-password')
    await user.click(screen.getByRole('button', { name: 'Ho già un account' }))
    expect(screen.getByRole('button', { name: 'Accedi' })).toBeInTheDocument()
  })

  test('registra con l’email ripulita e la password scelta', async () => {
    const auth = signedOut()
    renderScreen(<Login />, { auth })
    await register()
    expect(auth.signUp).toHaveBeenCalledWith('amica@example.com', 'una-password-lunga')
    expect(auth.signIn).not.toHaveBeenCalled()
  })

  test('password troppo corta: lo dice senza registrare', async () => {
    const auth = signedOut()
    renderScreen(<Login />, { auth })
    await register('corta')
    expect(await screen.findByRole('alert')).toHaveTextContent('La password deve avere almeno 8 caratteri.')
    expect(auth.signUp).not.toHaveBeenCalled()
  })

  test.each([
    [{ status: 403 }, 'Questa email non è stata invitata.'],
    [{ status: 422, code: 'user_already_exists' }, 'Esiste già un account con questa email. Accedi.'],
    [{ status: 422, code: 'signup_disabled' }, 'Le registrazioni non sono attive.'],
    [{ status: 422, code: 'weak_password' }, 'Questa password è troppo debole. Scegline una più lunga.'],
  ])('errore %o → messaggio chiaro', async (error, message) => {
    renderScreen(<Login />, { auth: signedOut({ signUp: vi.fn().mockRejectedValue(error) }) })
    await register()
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })

  test('database irraggiungibile durante la registrazione', async () => {
    renderScreen(<Login />, { auth: signedOut({ signUp: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')) }) })
    await register()
    expect(await screen.findByRole('alert')).toHaveTextContent('Non riesco a raggiungere il database.')
  })

  test('se serve la conferma via email lo dice e riporta all’accesso', async () => {
    renderScreen(<Login />, { auth: signedOut({ signUp: vi.fn().mockResolvedValue('needs-confirmation') }) })
    await register()
    expect(
      await screen.findByText('Account creato. Controlla la posta per confermare l’email, poi accedi.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Accedi' })).toBeInTheDocument()
  })
})
