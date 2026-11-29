import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import App, { Shell } from './App'
import { AuthContext } from './auth/AuthProvider'
import { fakeAuth } from './test-utils'

vi.mock('./lib/booksRepo', async (original) => ({
  ...(await original<typeof import('./lib/booksRepo')>()),
  listBooks: vi.fn().mockResolvedValue([]),
}))

const renderShell = (auth = fakeAuth(), route = '/') =>
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[route]}>
        <Shell />
      </MemoryRouter>
    </AuthContext.Provider>,
  )

test('senza configurazione spiega cosa manca invece di rompersi', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Diario di lettura' })).toBeInTheDocument()
  expect(screen.getByText(/\.env\.local/)).toBeInTheDocument()
})

test('senza accesso ogni percorso mostra il modulo di accesso', () => {
  renderShell(fakeAuth({ status: 'signed-out', userId: null }), '/impostazioni')
  expect(screen.getByRole('button', { name: 'Accedi' })).toBeInTheDocument()
})

test('durante il controllo della sessione non mostra il modulo di accesso', () => {
  renderShell(fakeAuth({ status: 'loading', userId: null }))
  expect(screen.queryByRole('button', { name: 'Accedi' })).not.toBeInTheDocument()
})

test('con l’accesso mostra la libreria', async () => {
  renderShell()
  expect(await screen.findByRole('heading', { name: 'Diario di lettura' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Accedi' })).not.toBeInTheDocument()
})

test('percorso sconosciuto riporta alla libreria', async () => {
  renderShell(fakeAuth(), '/non-esiste')
  expect(await screen.findByRole('heading', { name: 'Diario di lettura' })).toBeInTheDocument()
})
