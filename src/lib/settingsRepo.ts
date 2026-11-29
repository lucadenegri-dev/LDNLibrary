import { withStatus } from './dbError'
import { getSupabase } from './supabase'

/** Le impostazioni dell'app sono una sola riga condivisa: chi la gestisce e la chiave di Google Books. */
export type AppSettings = { ownerId: string | null; googleBooksKey: string }

export async function getAppSettings(): Promise<AppSettings> {
  const { data, error, status } = await getSupabase()
    .from('app_settings')
    .select('owner_id, google_books_key')
    .maybeSingle()
  if (error) throw withStatus(error, status)
  return {
    ownerId: typeof data?.owner_id === 'string' ? data.owner_id : null,
    googleBooksKey: typeof data?.google_books_key === 'string' ? data.google_books_key : '',
  }
}

/** La chiave che tutti gli utenti usano per cercare su Google Books. */
export async function getGoogleBooksKey(): Promise<string> {
  return (await getAppSettings()).googleBooksKey
}

/** Solo il proprietario può cambiarla: per gli altri il database non modifica nessuna riga. */
export async function setGoogleBooksKey(key: string): Promise<void> {
  const { data, error, status } = await getSupabase()
    .from('app_settings')
    .update({ google_books_key: key.trim() })
    .eq('id', true)
    .select('google_books_key')
  if (error) throw withStatus(error, status)
  if (!Array.isArray(data) || data.length === 0) {
    throw Object.assign(new Error('Solo chi gestisce l’app può cambiare la chiave'), { status: 403 })
  }
}
