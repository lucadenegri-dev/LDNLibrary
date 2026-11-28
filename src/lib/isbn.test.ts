import { isBookBarcode, parseIsbn } from './isbn'

test('ISBN-13 valido, con e senza trattini', () => {
  expect(parseIsbn('9788845207051')).toEqual({ isbn13: '9788845207051', isbn10: '8845207056' })
  expect(parseIsbn('978-88-452-0705-1')).toEqual({ isbn13: '9788845207051', isbn10: '8845207056' })
  expect(parseIsbn(' 978 88 452 0705 1 ')?.isbn13).toBe('9788845207051')
})

test('ISBN-10 convertito, anche con X finale minuscola', () => {
  expect(parseIsbn('8845207056')?.isbn13).toBe('9788845207051')
  expect(parseIsbn('080442957x')).toEqual({ isbn13: '9780804429573', isbn10: '080442957X' })
})

test('cifra di controllo sbagliata o testo qualsiasi', () => {
  expect(parseIsbn('9788845207052')).toBeNull()
  expect(parseIsbn('8845207057')).toBeNull()
  expect(parseIsbn('')).toBeNull()
  expect(parseIsbn('ciao')).toBeNull()
  expect(parseIsbn('8001120000002')).toBeNull()
})

test('979 non ha ISBN-10', () => {
  expect(parseIsbn('9791280000002')).toEqual({ isbn13: '9791280000002', isbn10: null })
})

test('codice a barre di un libro', () => {
  expect(isBookBarcode('9788845207051')).toBe(true)
  expect(isBookBarcode('8001120000002')).toBe(false)
  expect(isBookBarcode('97888452')).toBe(false)
})
