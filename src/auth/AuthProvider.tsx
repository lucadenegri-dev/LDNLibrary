import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { claimBooksCache, clearBooksCache } from '../lib/cache'
import { getSupabase } from '../lib/supabase'

export type AuthStatus = 'loading' | 'signed-out' | 'signed-in'

export type AuthValue = {
  status: AuthStatus
  userId: string | null
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
}

export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth va usato dentro AuthProvider')
  return value
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [userId, setUserId] = useState<string | null>(null)

  useEffect(() => {
    const supabase = getSupabase()
    // onAuthStateChange comunica subito la sessione salvata (evento INITIAL_SESSION)
    // e poi ogni accesso, uscita o rinnovo.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      // Qui passano tutte le fini di sessione, non solo "Esci": scadenza, revoca, altro utente.
      claimBooksCache(session?.user.id ?? null)
      setUserId(session?.user.id ?? null)
      setStatus(session ? 'signed-in' : 'signed-out')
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
    }),
    [status, userId],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
