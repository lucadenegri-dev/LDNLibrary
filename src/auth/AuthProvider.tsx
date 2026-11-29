import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { cacheOwner, claimBooksCache, clearBooksCache } from '../lib/cache'
import { getSupabase, hasStoredSession } from '../lib/supabase'

export type AuthStatus = 'loading' | 'signed-out' | 'signed-in'

export type AuthValue = {
  status: AuthStatus
  userId: string | null
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  /** Crea un account. Se il progetto chiede la conferma via email, l'accesso arriva dopo. */
  signUp(email: string, password: string): Promise<'signed-in' | 'needs-confirmation'>
  changePassword(newPassword: string): Promise<void>
}

export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth va usato dentro AuthProvider')
  return value
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Se il dispositivo ricorda un accesso si entra subito, senza aspettare la rete:
  // senza connessione Supabase impiega una ventina di secondi prima di rispondere.
  const [remembered] = useState(() => (hasStoredSession() ? cacheOwner() : null))
  const [status, setStatus] = useState<AuthStatus>(remembered ? 'signed-in' : 'loading')
  const [userId, setUserId] = useState<string | null>(remembered)

  useEffect(() => {
    const supabase = getSupabase()
    // onAuthStateChange comunica subito la sessione salvata (evento INITIAL_SESSION)
    // e poi ogni accesso, uscita o rinnovo.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) {
        // Entra un utente: se è diverso dal precedente la copia locale di quello si cancella.
        claimBooksCache(session.user.id)
        setUserId(session.user.id)
        setStatus('signed-in')
        return
      }
      const owner = cacheOwner()
      if (event !== 'SIGNED_OUT' && owner && hasStoredSession()) {
        // "Nessuna sessione" ma sul dispositivo c'è ancora: non si è riusciti a rinnovarla
        // (rete assente). Non è un'uscita: si resta dentro, con l'elenco salvato in sola lettura.
        setUserId(owner)
        setStatus('signed-in')
        return
      }
      // Sessione finita davvero (uscita, scadenza, revoca): la copia locale si cancella.
      claimBooksCache(null)
      setUserId(null)
      setStatus('signed-out')
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const value = useMemo<AuthValue>(
    () => ({
      status,
      userId,
      async signIn(email, password) {
        const { error } = await getSupabase().auth.signInWithPassword({ email, password })
        if (error) throw error
      },
      async signOut() {
        // Si cancella subito, anche se la chiamata a Supabase qui sotto dovesse fallire.
        clearBooksCache()
        const { error } = await getSupabase().auth.signOut()
        if (error) throw error
      },
      async signUp(email, password) {
        const { data, error } = await getSupabase().auth.signUp({ email, password })
        if (error) throw error
        return data.session ? 'signed-in' : 'needs-confirmation'
      },
      async changePassword(newPassword) {
        const { error } = await getSupabase().auth.updateUser({ password: newPassword })
        if (error) throw error
      },
    }),
    [status, userId],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
