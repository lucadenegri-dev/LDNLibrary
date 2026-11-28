import { getSupabase } from './supabase'

/** La chiave di Google Books sta nell'account dell'utente, non nel codice. */
export async function getGoogleBooksKey(): Promise<string> {
  const { data, error } = await getSupabase()
    .from('settings')
    .select('google_books_key')
    .maybeSingle()
  if (error) throw error
  return typeof data?.google_books_key === 'string' ? data.google_books_key : ''
}

export async function setGoogleBooksKey(key: string): Promise<void> {
  const supabase = getSupabase()
  const { data: session } = await supabase.auth.getSession()
  const userId = session.session?.user.id
  if (!userId) throw Object.assign(new Error('Sessione assente'), { status: 401 })
  const { error } = await supabase
    .from('settings')
    .upsert({ user_id: userId, google_books_key: key.trim() }, { onConflict: 'user_id' })
  if (error) throw error
}
