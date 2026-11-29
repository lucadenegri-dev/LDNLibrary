import { formatPrice, isWebLink, parsePrice, priceInputText, siteName } from './price'

test('prezzo scritto con la virgola o col punto, con o senza simbolo', () => {
  expect(parsePrice('12,50')).toBe(12.5)
  expect(parsePrice('12.50')).toBe(12.5)
  expect(parsePrice(' 12,5 € ')).toBe(12.5)
  expect(parsePrice('€ 9')).toBe(9)
  expect(parsePrice('0')).toBe(0)
})

test('campo vuoto: nessun prezzo', () => {
  expect(parsePrice('')).toBeNull()
  expect(parsePrice('   ')).toBeNull()
})

test('testo che non è un prezzo', () => {
  expect(parsePrice('dodici')).toBe('invalid')
  expect(parsePrice('-5')).toBe('invalid')
  expect(parsePrice('12,50,3')).toBe('invalid')
  expect(parsePrice('1e3')).toBe('invalid')
})

test('si arrotonda ai centesimi', () => {
  expect(parsePrice('12,499')).toBe(12.5)
})

test('prezzo mostrato all’italiana', () => {
  expect(formatPrice(12.5)).toBe('12,50 €')
  expect(formatPrice(9)).toBe('9,00 €')
  expect(priceInputText(12.5)).toBe('12,50')
  expect(priceInputText(null)).toBe('')
})

test('riconosce un indirizzo web', () => {
  expect(isWebLink('https://www.ibs.it/libro')).toBe(true)
  expect(isWebLink('http://example.com')).toBe(true)
  expect(isWebLink('Libreria sotto casa')).toBe(false)
  expect(isWebLink('javascript:alert(1)')).toBe(false)
  expect(isWebLink('https://')).toBe(false)
})

test('nome del sito da mostrare al posto dell’indirizzo intero', () => {
  expect(siteName('https://www.adelphi.it/libro/9788845901843')).toBe('adelphi.it')
  expect(siteName(' https://shop.example.com/x?y=1 ')).toBe('shop.example.com')
  expect(siteName('Libreria sotto casa')).toBe('Libreria sotto casa')
})
