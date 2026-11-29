import { HashRouter, Navigate, Route, Routes } from 'react-router'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { isSupabaseConfigured } from './lib/supabase'
import AddBook from './screens/AddBook'
import BookDetail from './screens/BookDetail'
import Library from './screens/Library'
import Login from './screens/Login'
import Settings from './screens/Settings'

/** Le schermate, protette dall'accesso. Separata da App per poterla provare con accesso e percorsi finti. */
export function Shell() {
  const { status } = useAuth()

  if (status === 'loading') {
    return (
      <main className="screen" aria-busy="true">
        <p className="muted">Caricamento…</p>
      </main>
    )
  }
  if (status === 'signed-out') return <Login />

  return (
    <Routes>
      <Route path="/" element={<Library />} />
      <Route path="/aggiungi" element={<AddBook />} />
      <Route path="/libro/:id" element={<BookDetail />} />
      <Route path="/impostazioni" element={<Settings />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function MissingConfiguration() {
  return (
    <main className="screen">
      <h1>Diario di lettura</h1>
      <p role="alert" className="message message-error">
        Manca il collegamento a Supabase. Copia <code>.env.example</code> in <code>.env.local</code>,
        inserisci indirizzo e chiave pubblica del progetto e riavvia l'app.
      </p>
    </main>
  )
}

export default function App() {
  if (!isSupabaseConfigured()) return <MissingConfiguration />
  return (
    <AuthProvider>
      <HashRouter>
        <Shell />
      </HashRouter>
    </AuthProvider>
  )
}
