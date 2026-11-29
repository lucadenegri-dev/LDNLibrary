import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { AuthContext, type AuthValue } from './auth/AuthProvider'

export function fakeAuth(patch: Partial<AuthValue> = {}): AuthValue {
  return {
    status: 'signed-in',
    userId: 'u1',
    signIn: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    signUp: vi.fn().mockResolvedValue('signed-in'),
    changePassword: vi.fn().mockResolvedValue(undefined),
    ...patch,
  }
}

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="location">{location.pathname + location.search}</span>
}

/** Monta una schermata dentro accesso e percorsi finti. `path` è il modello del percorso, `route` l'indirizzo aperto. */
export function renderScreen(
  ui: ReactElement,
  options: { auth?: AuthValue; route?: string; path?: string } = {},
) {
  const { auth = fakeAuth(), route = '/', path = '*' } = options
  return {
    auth,
    ...render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route path={path} element={ui} />
            <Route path="*" element={null} />
          </Routes>
          <LocationProbe />
        </MemoryRouter>
      </AuthContext.Provider>,
    ),
  }
}
