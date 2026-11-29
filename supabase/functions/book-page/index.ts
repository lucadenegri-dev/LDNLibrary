// Funzione Supabase "book-page".
//
// Un sito nel browser non può leggere le pagine di un altro sito. Questa funzione fa da tramite:
// riceve l'indirizzo della pagina di un libro, la scarica e la restituisce all'app, che ne ricava
// i dati. Risponde solo a un utente con accesso effettuato e solo per pagine web pubbliche.
//
// Installazione: pannello Supabase → Edge Functions → Deploy a new function → nome "book-page",
// incollare questo file. Oppure, con la CLI: supabase functions deploy book-page

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const MAX_BYTES = 2 * 1024 * 1024
const TIMEOUT_MS = 8000
const MAX_REDIRECTS = 3

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
  })

/** Solo siti pubblici raggiunti per nome: niente indirizzi numerici, interni o con porte insolite. */
function publicHttpsUrl(text: unknown): URL | null {
  if (typeof text !== 'string') return null
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase()
  if (url.protocol !== 'https:' || url.port !== '' || url.username !== '' || url.password !== '') return null
  if (!host.includes('.') || host.includes(':') || /^[\d.]+$/.test(host)) return null
  if (host === 'localhost' || /\.(local|localhost|internal|lan|home|corp|test|invalid)$/.test(host)) return null
  return url
}

/** Vero solo se la richiesta porta la sessione di un utente dell'app. */
async function hasUser(request: Request): Promise<boolean> {
  const authorization = request.headers.get('Authorization')
  const apikey = request.headers.get('apikey')
  const base = Deno.env.get('SUPABASE_URL')
  if (!authorization || !apikey || !base) return false
  try {
    const response = await fetch(`${base}/auth/v1/user`, { headers: { Authorization: authorization, apikey } })
    if (!response.ok) return false
    const user = await response.json()
    return typeof user?.id === 'string'
  } catch {
    return false
  }
}

/** Legge il corpo fino al limite, senza fidarsi della dimensione dichiarata. */
async function readLimited(response: Response): Promise<string | null> {
  const reader = response.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_BYTES) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  const charset = /charset=([\w-]+)/i.exec(response.headers.get('content-type') ?? '')?.[1] ?? 'utf-8'
  try {
    return new TextDecoder(charset).decode(bytes)
  } catch {
    return new TextDecoder('utf-8').decode(bytes)
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (request.method !== 'POST') return reply(405, { error: 'Metodo non ammesso' })
  if (!(await hasUser(request))) return reply(401, { error: 'Serve un accesso valido' })

  let requested: unknown
  try {
    requested = (await request.json())?.url
  } catch {
    return reply(422, { error: 'Richiesta non leggibile' })
  }
  let url = publicHttpsUrl(requested)
  if (!url) return reply(422, { error: 'Indirizzo non ammesso' })

  const signal = AbortSignal.timeout(TIMEOUT_MS)
  try {
    // I reindirizzamenti si seguono a mano, ricontrollando ogni indirizzo.
    for (let hop = 0; ; hop++) {
      const response = await fetch(url, {
        redirect: 'manual',
        signal,
        headers: { Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'it,en;q=0.8' },
      })
      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel()
        const next = publicHttpsUrl(new URL(response.headers.get('location') ?? '', url).toString())
        if (!next || hop >= MAX_REDIRECTS) return reply(422, { error: 'Reindirizzamento non ammesso' })
        url = next
        continue
      }
      if (!response.ok) {
        await response.body?.cancel()
        return reply(422, { error: `La pagina ha risposto ${response.status}` })
      }
      if (!/html/i.test(response.headers.get('content-type') ?? '')) {
        await response.body?.cancel()
        return reply(422, { error: 'Non è una pagina web' })
      }
      const html = await readLimited(response)
      if (html === null) return reply(422, { error: 'Pagina troppo grande' })
      return reply(200, { url: url.toString(), html })
    }
  } catch {
    return reply(502, { error: 'Pagina non raggiungibile' })
  }
})
