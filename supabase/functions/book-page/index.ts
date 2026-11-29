// Funzione Supabase "book-page".
//
// Un sito nel browser non può leggere le pagine di un altro sito. Questa funzione fa da tramite:
// riceve l'indirizzo della pagina di un libro, la scarica e la restituisce all'app, che ne ricava
// i dati. Risponde solo a un utente con accesso effettuato e solo per pagine web pubbliche.
//
// Installazione: pannello Supabase → Edge Functions → Deploy a new function → nome "book-page",
// incollare questo file. Oppure, con la CLI: supabase functions deploy book-page
//
// Le regole di sicurezza (publicHttpsUrl, isPublicAddress, hostIsSafe) sono funzioni pure, provate
// dai test dell'app in src/lib/bookPageFunction.test.ts.

// In Supabase `Deno` esiste; nei test dell'app (Node) no. La dichiarazione serve solo ai tipi.
declare const Deno: {
  env: { get(name: string): string | undefined }
  serve(handler: (request: Request) => Response | Promise<Response>): unknown
  resolveDns?: (host: string, type: 'A' | 'AAAA') => Promise<string[]>
}

type Resolver = (host: string, type: 'A' | 'AAAA') => Promise<string[]>

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const MAX_BYTES = 2 * 1024 * 1024
const TIMEOUT_MS = 8000
const MAX_REDIRECTS = 3

// Siti ammessi anche quando non si riesce a controllare a quale indirizzo di rete portano.
const KNOWN_HOSTS = new Set([
  'www.adelphi.it',
  'www.einaudi.it',
  'www.feltrinellieditore.it',
  'www.lafeltrinelli.it',
  'www.ibs.it',
  'www.mondadoristore.it',
  'www.sellerio.it',
  'www.bompiani.it',
  'www.garzanti.it',
  'www.neripozza.it',
  'www.edizionieo.it',
  'www.libreriauniversitaria.it',
  'www.hoepli.it',
])

/** Solo siti raggiunti per nome in https: niente indirizzi numerici, interni o con porte insolite. */
export function publicHttpsUrl(text: unknown): URL | null {
  if (typeof text !== 'string') return null
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase()
  if (url.protocol !== 'https:' || url.port !== '' || url.username !== '' || url.password !== '') return null
  if (!host.includes('.') || host.includes(':') || host.includes('[') || /^[\d.]+$/.test(host)) return null
  if (host === 'localhost' || /\.(local|localhost|internal|lan|home|corp|test|invalid)$/.test(host)) return null
  return url
}

function parseIpv4(text: string): number[] | null {
  const parts = text.split('.')
  if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/.test(part))) return null
  const octets = parts.map(Number)
  return octets.every((octet) => octet <= 255) ? octets : null
}

/** Sedici byte di un indirizzo IPv6, anche abbreviato con "::" o con la coda scritta come IPv4. */
function parseIpv6(text: string): number[] | null {
  if (!text.includes(':')) return null
  let source = text
  const tail = source.slice(source.lastIndexOf(':') + 1)
  if (tail.includes('.')) {
    const v4 = parseIpv4(tail)
    if (!v4) return null
    const hex = (a: number, b: number) => ((a << 8) | b).toString(16)
    source = source.slice(0, source.lastIndexOf(':') + 1) + hex(v4[0], v4[1]) + ':' + hex(v4[2], v4[3])
  }
  const halves = source.split('::')
  if (halves.length > 2) return null
  const groups = (part: string) => (part === '' ? [] : part.split(':'))
  const head = groups(halves[0])
  const rest = halves.length === 2 ? groups(halves[1]) : []
  const missing = 8 - head.length - rest.length
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null
  const all = [...head, ...Array(halves.length === 2 ? missing : 0).fill('0'), ...rest]
  if (!all.every((group) => /^[0-9a-f]{1,4}$/i.test(group))) return null
  return all.flatMap((group) => {
    const value = parseInt(group, 16)
    return [value >> 8, value & 0xff]
  })
}

function publicIpv4([a, b, c]: number[]): boolean {
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false // questa rete, privata, locale, multicast e riservati
  if (a === 100 && b >= 64 && b <= 127) return false // reti degli operatori (CGNAT)
  if (a === 169 && b === 254) return false // collegamento locale, compresi i servizi di metadati dei cloud
  if (a === 172 && b >= 16 && b <= 31) return false // privata
  if (a === 192 && b === 168) return false // privata
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false // riservata, documentazione
  if (a === 198 && (b === 18 || b === 19)) return false // prove di rete
  if ((a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113)) return false // documentazione
  return true
}

/** Vero solo per un indirizzo di rete raggiungibile su internet: non locale, privato o riservato. */
export function isPublicAddress(ip: string): boolean {
  const v4 = parseIpv4(ip)
  if (v4) return publicIpv4(v4)
  const v6 = parseIpv6(ip)
  if (!v6) return false
  const zeroUntil = (end: number) => v6.slice(0, end).every((byte) => byte === 0)
  // IPv4 scritto dentro un IPv6 (::ffff:a.b.c.d): vale la regola dell'IPv4.
  if (zeroUntil(10) && v6[10] === 0xff && v6[11] === 0xff) return publicIpv4(v6.slice(12))
  if (zeroUntil(12)) return false // non specificato (::), locale (::1) e vecchi IPv4 compatibili
  if ((v6[0] & 0xfe) === 0xfc) return false // locali uniche (fc00::/7)
  if (v6[0] === 0xfe && (v6[1] & 0xc0) === 0x80) return false // collegamento locale (fe80::/10)
  if (v6[0] === 0xff) return false // multicast
  if (v6[0] === 0x20 && v6[1] === 0x02) return false // 6to4: contiene un IPv4 qualsiasi
  if (v6[0] === 0x20 && v6[1] === 0x01 && v6[2] === 0x0d && v6[3] === 0xb8) return false // documentazione
  if (v6[0] === 0x20 && v6[1] === 0x01 && v6[2] === 0 && v6[3] === 0) return false // Teredo
  if (v6[0] === 0 && v6[1] === 0x64 && v6[2] === 0xff && v6[3] === 0x9b) return false // NAT64: contiene un IPv4
  return true
}

/**
 * Un nome dall'aspetto pubblico può portare a un indirizzo interno. Prima di ogni richiesta si
 * guarda a quali indirizzi porta il nome: se anche uno solo non è pubblico, si rifiuta.
 * Se il nome non si riesce a risolvere da qui, passano solo i siti dell'elenco.
 * Resta un margine teorico (il nome potrebbe cambiare indirizzo tra il controllo e la richiesta):
 * per questo la funzione risponde soltanto a chi ha fatto l'accesso all'app.
 */
export async function hostIsSafe(host: string, resolve: Resolver | undefined): Promise<boolean> {
  const lookups = resolve
    ? await Promise.allSettled([resolve(host, 'A'), resolve(host, 'AAAA')])
    : []
  const addresses = lookups.flatMap((lookup) => (lookup.status === 'fulfilled' ? lookup.value : []))
  if (addresses.length > 0) return addresses.every(isPublicAddress)
  return KNOWN_HOSTS.has(host)
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
  })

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

async function handle(request: Request): Promise<Response> {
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

  const resolve: Resolver | undefined =
    typeof Deno.resolveDns === 'function' ? (host, type) => Deno.resolveDns!(host, type) : undefined
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  try {
    // I reindirizzamenti si seguono a mano: ogni indirizzo, anche intermedio, viene ricontrollato.
    for (let hop = 0; ; hop++) {
      if (!(await hostIsSafe(url.hostname.toLowerCase(), resolve))) {
        return reply(422, { error: 'Indirizzo non ammesso' })
      }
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
}

if (typeof Deno !== 'undefined') Deno.serve(handle)
