// La funzione gira su Supabase (Deno), ma le sue regole di sicurezza sono funzioni pure:
// si provano qui, importandole dal file che viene installato.
import { hostIsSafe, isPublicAddress, publicHttpsUrl } from '../../supabase/functions/book-page/index'

describe('indirizzi ammessi', () => {
  test.each([
    'https://www.adelphi.it/libro/9788845901843',
    'https://www.ibs.it/libro/e/9788845901843?x=1',
  ])('ammesso: %s', (url) => {
    expect(publicHttpsUrl(url)?.toString()).toBe(url)
  })

  test.each([
    'http://www.adelphi.it/libro/1',
    'https://localhost/x',
    'https://intranet/x',
    'https://127.0.0.1/x',
    'https://[::1]/x',
    'https://10.0.0.5/x',
    'https://www.adelphi.it:8443/x',
    'https://utente:segreto@www.adelphi.it/x',
    'https://server.internal/x',
    'https://stampante.local/x',
    'ftp://www.adelphi.it/x',
    'file:///etc/passwd',
    'non un indirizzo',
    '',
  ])('rifiutato: %s', (url) => {
    expect(publicHttpsUrl(url)).toBeNull()
  })

  test('rifiuta ciò che non è testo', () => {
    expect(publicHttpsUrl(undefined)).toBeNull()
    expect(publicHttpsUrl({ url: 'https://www.adelphi.it' })).toBeNull()
  })
})

describe('indirizzi di rete pubblici', () => {
  test.each(['93.184.216.34', '8.8.8.8', '172.32.0.1', '172.15.255.255', '100.128.0.1', '2606:4700::1111', '::ffff:8.8.8.8'])(
    'pubblico: %s',
    (ip) => expect(isPublicAddress(ip)).toBe(true),
  )

  test.each([
    '127.0.0.1',
    '127.255.255.254',
    '0.0.0.0',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '100.127.255.255',
    '192.0.0.1',
    '198.18.0.1',
    '224.0.0.1',
    '240.0.0.1',
    '255.255.255.255',
    '::1',
    '::',
    'fe80::1',
    'fc00::1',
    'fd12:3456::1',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::ffff:10.0.0.1',
    '::ffff:7f00:1',
    '64:ff9b::7f00:1',
    '2001:db8::1',
    'non un indirizzo',
    '1.2.3',
    '1.2.3.999',
    '',
  ])('non pubblico: %s', (ip) => expect(isPublicAddress(ip)).toBe(false))
})

describe('a quale indirizzo porta il nome del sito', () => {
  const resolver = (records: Record<string, string[] | Error>) => async (_host: string, type: 'A' | 'AAAA') => {
    const value = records[type]
    if (value instanceof Error || value === undefined) throw value ?? new Error('NoData')
    return value
  }

  test('nome che porta a un indirizzo pubblico: ammesso', async () => {
    expect(await hostIsSafe('www.esempio.it', resolver({ A: ['93.184.216.34'], AAAA: ['2606:4700::1111'] }))).toBe(true)
    expect(await hostIsSafe('www.esempio.it', resolver({ A: ['93.184.216.34'] }))).toBe(true)
  })

  test('nome pubblico che porta a un indirizzo interno: rifiutato', async () => {
    expect(await hostIsSafe('finto.esempio.it', resolver({ A: ['169.254.169.254'] }))).toBe(false)
    expect(await hostIsSafe('finto.esempio.it', resolver({ A: ['10.0.0.5'] }))).toBe(false)
    expect(await hostIsSafe('finto.esempio.it', resolver({ AAAA: ['::1'] }))).toBe(false)
  })

  test('basta un solo indirizzo interno tra tanti per rifiutare', async () => {
    expect(await hostIsSafe('misto.esempio.it', resolver({ A: ['93.184.216.34', '127.0.0.1'] }))).toBe(false)
    expect(await hostIsSafe('misto.esempio.it', resolver({ A: ['93.184.216.34'], AAAA: ['fe80::1'] }))).toBe(false)
  })

  test('anche un sito conosciuto viene rifiutato se porta a un indirizzo interno', async () => {
    expect(await hostIsSafe('www.adelphi.it', resolver({ A: ['192.168.1.10'] }))).toBe(false)
  })

  test('se il nome non si riesce a risolvere, passano solo i siti conosciuti', async () => {
    expect(await hostIsSafe('www.adelphi.it', resolver({}))).toBe(true)
    expect(await hostIsSafe('sconosciuto.esempio.it', resolver({}))).toBe(false)
    expect(await hostIsSafe('www.adelphi.it', undefined)).toBe(true)
    expect(await hostIsSafe('sconosciuto.esempio.it', undefined)).toBe(false)
  })
})
