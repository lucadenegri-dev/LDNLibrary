import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { downloadBackup } from '../lib/backup'
import { emptyDraft, listBooks } from '../lib/booksRepo'
import { addInvite, InviteError, listInvites, removeInvite } from '../lib/invitesRepo'
import { getAppSettings, setGoogleBooksKey } from '../lib/settingsRepo'
import type { Book } from '../lib/types'
import { fakeAuth, renderScreen } from '../test-utils'
import Settings from './Settings'

vi.mock('../lib/settingsRepo', () => ({ getAppSettings: vi.fn(), setGoogleBooksKey: vi.fn() }))
vi.mock('../lib/invitesRepo', async (original) => ({
  ...(await original<typeof import('../lib/invitesRepo')>()),
  listInvites: vi.fn(),
  addInvite: vi.fn(),
  removeInvite: vi.fn(),
}))
vi.mock('../lib/booksRepo', async (original) => ({
  ...(await original<typeof import('../lib/booksRepo')>()),
  listBooks: vi.fn(),
}))
vi.mock('../lib/backup', async (original) => ({
  ...(await original<typeof import('../lib/backup')>()),
  downloadBackup: vi.fn(),
}))

const books: Book[] = [
  { ...emptyDraft('2026-11-28'), id: 'b1', title: 'Uno', createdAt: 'c', updatedAt: 'u' },
]

// L'utente finto dei test è 'u1': con ownerId 'u1' è il proprietario, altrimenti un amico.
const asOwner = () => vi.mocked(getAppSettings).mockResolvedValue({ ownerId: 'u1', googleBooksKey: 'CHIAVE-ATTUALE' })
const asFriend = () => vi.mocked(getAppSettings).mockResolvedValue({ ownerId: 'altro', googleBooksKey: 'CHIAVE-ATTUALE' })

beforeEach(() => {
  asOwner()
  vi.mocked(setGoogleBooksKey).mockResolvedValue(undefined)
  vi.mocked(listBooks).mockResolvedValue(books)
  vi.mocked(listInvites).mockResolvedValue(['amica@example.com'])
  vi.mocked(addInvite).mockImplementation(async (email) => email.trim().toLowerCase())
  vi.mocked(removeInvite).mockResolvedValue(undefined)
})

const keyField = () => screen.getByLabelText('Chiave Google Books')

describe('chiave di Google Books (solo il proprietario)', () => {
  test('carica la chiave salvata, mascherata', async () => {
    renderScreen(<Settings />)
    await waitFor(() => expect(keyField()).toHaveValue('CHIAVE-ATTUALE'))
    expect(keyField()).toHaveClass('masked')
  })

  test('il campo della chiave non è un campo password: il telefono non deve proporla al posto della password di accesso', async () => {
    renderScreen(<Settings />)
    await waitFor(() => expect(keyField()).toHaveValue('CHIAVE-ATTUALE'))
    expect(keyField()).toHaveAttribute('type', 'text')
    expect(keyField()).toHaveAttribute('autocomplete', 'off')
  })

  test('il bottone Mostra rende leggibile la chiave', async () => {
    renderScreen(<Settings />)
    await waitFor(() => expect(keyField()).toHaveValue('CHIAVE-ATTUALE'))
    await userEvent.click(screen.getByRole('button', { name: 'Mostra' }))
    expect(keyField()).not.toHaveClass('masked')
    expect(screen.getByRole('button', { name: 'Nascondi' })).toBeInTheDocument()
  })

  test('salva la chiave senza spazi ai lati e lo conferma', async () => {
    renderScreen(<Settings />)
    const user = userEvent.setup()
    await waitFor(() => expect(keyField()).toHaveValue('CHIAVE-ATTUALE'))
    await user.clear(keyField())
    await user.type(keyField(), '  NUOVA-CHIAVE ')
    await user.click(screen.getByRole('button', { name: 'Salva chiave' }))
    expect(await screen.findByText('Chiave salvata.')).toBeInTheDocument()
    expect(setGoogleBooksKey).toHaveBeenCalledWith('NUOVA-CHIAVE')
  })

  test('se il salvataggio della chiave fallisce lo dice', async () => {
    vi.mocked(setGoogleBooksKey).mockRejectedValue(new TypeError('Failed to fetch'))
    renderScreen(<Settings />)
    const user = userEvent.setup()
    await waitFor(() => expect(keyField()).toHaveValue('CHIAVE-ATTUALE'))
    await user.click(screen.getByRole('button', { name: 'Salva chiave' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Non riesco a raggiungere il database.')
    expect(screen.queryByText('Chiave salvata.')).not.toBeInTheDocument()
  })

  test('se le impostazioni non si riescono a leggere lo dice, senza mostrare un campo chiave vuoto', async () => {
    vi.mocked(getAppSettings).mockRejectedValue(new TypeError('Failed to fetch'))
    renderScreen(<Settings />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Non riesco a raggiungere il database.')
    expect(screen.queryByLabelText('Chiave Google Books')).not.toBeInTheDocument()
  })
})

describe('amici invitati (solo il proprietario)', () => {
  const emailField = () => screen.getByLabelText('Email da invitare')

  test('mostra chi è già invitato', async () => {
    renderScreen(<Settings />)
    expect(await screen.findByText('amica@example.com')).toBeInTheDocument()
  })

  test('invitare un’email la aggiunge all’elenco e svuota il campo', async () => {
    renderScreen(<Settings />)
    const user = userEvent.setup()
    await screen.findByText('amica@example.com')
    await user.type(emailField(), ' Amico@Example.com ')
    await user.click(screen.getByRole('button', { name: 'Invita' }))
    expect(await screen.findByText('amico@example.com')).toBeInTheDocument()
    // Un campo di tipo email toglie da solo gli spazi ai lati; a mettere in minuscolo pensa addInvite.
    expect(addInvite).toHaveBeenCalledWith('Amico@Example.com')
    expect(emailField()).toHaveValue('')
  })

  test.each([
    ['invalid-email', 'Scrivi un indirizzo email valido.'],
    ['already-invited', 'Questa email è già nell’elenco.'],
  ] as const)('invito %s: lo dice e non cambia l’elenco', async (kind, message) => {
    vi.mocked(addInvite).mockRejectedValue(new InviteError(kind))
    renderScreen(<Settings />)
    const user = userEvent.setup()
    await screen.findByText('amica@example.com')
    await user.type(emailField(), 'qualcosa')
    await user.click(screen.getByRole('button', { name: 'Invita' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
  })

  test('togliere un invito lo fa sparire dall’elenco', async () => {
    renderScreen(<Settings />)
    const row = (await screen.findByText('amica@example.com')).closest('li') as HTMLElement
    await userEvent.click(within(row).getByRole('button', { name: 'Togli amica@example.com' }))
    await waitFor(() => expect(screen.queryByText('amica@example.com')).not.toBeInTheDocument())
    expect(removeInvite).toHaveBeenCalledWith('amica@example.com')
    expect(screen.getByText('Nessun invito in attesa.')).toBeInTheDocument()
  })
})

describe('un amico', () => {
  beforeEach(asFriend)

  test('non vede né la chiave né gli inviti, e l’elenco degli inviti non viene nemmeno chiesto', async () => {
    renderScreen(<Settings />)
    await screen.findByRole('button', { name: 'Cambia password' })
    await waitFor(() => expect(getAppSettings).toHaveBeenCalled())
    expect(screen.queryByLabelText('Chiave Google Books')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Email da invitare')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Amici' })).not.toBeInTheDocument()
    expect(listInvites).not.toHaveBeenCalled()
  })

  test('può comunque esportare il backup, cambiare password e uscire', async () => {
    renderScreen(<Settings />)
    expect(await screen.findByRole('button', { name: 'Esporta backup' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cambia password' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Esci' })).toBeInTheDocument()
  })
})

describe('cambio password', () => {
  const field = () => screen.getByLabelText('Nuova password')

  test('cambia la password e lo conferma', async () => {
    const { auth } = renderScreen(<Settings />)
    const user = userEvent.setup()
    await user.type(field(), 'nuova-password-1')
    await user.click(screen.getByRole('button', { name: 'Cambia password' }))
    expect(await screen.findByText('Password cambiata.')).toBeInTheDocument()
    expect(auth.changePassword).toHaveBeenCalledWith('nuova-password-1')
    expect(field()).toHaveValue('')
  })

  test('password troppo corta: lo dice senza cambiarla', async () => {
    const { auth } = renderScreen(<Settings />)
    const user = userEvent.setup()
    await user.type(field(), 'corta')
    await user.click(screen.getByRole('button', { name: 'Cambia password' }))
    expect(await screen.findByText('La password deve avere almeno 8 caratteri.')).toBeInTheDocument()
    expect(auth.changePassword).not.toHaveBeenCalled()
  })

  test('se il cambio fallisce lo dice', async () => {
    const auth = fakeAuth({ changePassword: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')) })
    renderScreen(<Settings />, { auth })
    const user = userEvent.setup()
    await user.type(field(), 'nuova-password-1')
    await user.click(screen.getByRole('button', { name: 'Cambia password' }))
    expect(await screen.findByText(/Non riesco a raggiungere il database/)).toBeInTheDocument()
    expect(screen.queryByText('Password cambiata.')).not.toBeInTheDocument()
  })

  test('il campo dice al telefono che è una password nuova, da salvare', () => {
    renderScreen(<Settings />)
    expect(field()).toHaveAttribute('type', 'password')
    expect(field()).toHaveAttribute('autocomplete', 'new-password')
  })
})

test('esporta: scarica il backup con tutti i libri', async () => {
  renderScreen(<Settings />)
  await userEvent.click(screen.getByRole('button', { name: 'Esporta backup' }))
  await waitFor(() => expect(downloadBackup).toHaveBeenCalledWith(books))
})

test('se l’elenco non si riesce a leggere non scarica un backup vuoto', async () => {
  vi.mocked(listBooks).mockRejectedValue(new TypeError('Failed to fetch'))
  renderScreen(<Settings />)
  await userEvent.click(screen.getByRole('button', { name: 'Esporta backup' }))
  expect(await screen.findByText(/Non riesco a raggiungere il database/)).toBeInTheDocument()
  expect(downloadBackup).not.toHaveBeenCalled()
})

test('esci chiama signOut', async () => {
  const { auth } = renderScreen(<Settings />)
  await userEvent.click(screen.getByRole('button', { name: 'Esci' }))
  expect(auth.signOut).toHaveBeenCalled()
})

test('dalle impostazioni si torna all’elenco con "Indietro"', () => {
  renderScreen(<Settings />)
  expect(screen.getByRole('link', { name: 'Indietro' })).toHaveAttribute('href', '/')
})

test('le impostazioni non nominano i servizi tecnici dietro l’app', async () => {
  renderScreen(<Settings />)
  await screen.findByText('amica@example.com')
  expect(screen.getByText('Il backup contiene dati, descrizioni e note, ma non le foto di copertina che hai caricato.')).toBeInTheDocument()
  expect(screen.queryByText(/Supabase/i)).not.toBeInTheDocument()
})
