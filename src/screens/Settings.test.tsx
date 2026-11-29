import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { downloadBackup } from '../lib/backup'
import { emptyDraft, listBooks } from '../lib/booksRepo'
import { getGoogleBooksKey, setGoogleBooksKey } from '../lib/settingsRepo'
import type { Book } from '../lib/types'
import { renderScreen } from '../test-utils'
import Settings from './Settings'

vi.mock('../lib/settingsRepo', () => ({ getGoogleBooksKey: vi.fn(), setGoogleBooksKey: vi.fn() }))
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

beforeEach(() => {
  vi.mocked(getGoogleBooksKey).mockResolvedValue('CHIAVE-ATTUALE')
  vi.mocked(setGoogleBooksKey).mockResolvedValue(undefined)
  vi.mocked(listBooks).mockResolvedValue(books)
})

const keyField = () => screen.getByLabelText('Chiave Google Books')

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

test('se la chiave non si riesce a leggere lo dice, senza far credere che sia vuota', async () => {
  vi.mocked(getGoogleBooksKey).mockRejectedValue(new TypeError('Failed to fetch'))
  renderScreen(<Settings />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Non riesco a raggiungere il database.')
  expect(screen.getByRole('button', { name: 'Salva chiave' })).toBeDisabled()
})

test('esporta: scarica il backup con tutti i libri', async () => {
  renderScreen(<Settings />)
  await userEvent.click(screen.getByRole('button', { name: 'Esporta backup' }))
  await waitFor(() => expect(downloadBackup).toHaveBeenCalledWith(books))
  expect(
    screen.getByText(
      'Il backup contiene dati, descrizioni e note. Le foto di copertina che hai caricato restano su Supabase.',
    ),
  ).toBeInTheDocument()
})

test('se l’elenco non si riesce a leggere non scarica un backup vuoto', async () => {
  vi.mocked(listBooks).mockRejectedValue(new TypeError('Failed to fetch'))
  renderScreen(<Settings />)
  await userEvent.click(screen.getByRole('button', { name: 'Esporta backup' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Non riesco a raggiungere il database.')
  expect(downloadBackup).not.toHaveBeenCalled()
})

test('esci chiama signOut', async () => {
  const { auth } = renderScreen(<Settings />)
  await userEvent.click(screen.getByRole('button', { name: 'Esci' }))
  expect(auth.signOut).toHaveBeenCalled()
})

test('dalle impostazioni si torna all’elenco con "Indietro"', async () => {
  renderScreen(<Settings />)
  expect(screen.getByRole('link', { name: 'Indietro' })).toHaveAttribute('href', '/')
})
