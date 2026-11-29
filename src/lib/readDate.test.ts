import {
  formatReadDate,
  readSentence,
  readYear,
  shortReadDate,
  toStoredDate,
  todayLocal,
  wishlistSince,
} from './readDate'

test('oggi nel fuso locale, anche poco dopo mezzanotte', () => {
  expect(todayLocal(new Date(2026, 10, 28, 0, 30))).toBe('2026-11-28')
  expect(todayLocal(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
})

test('data salvata secondo la precisione', () => {
  expect(toStoredDate(2026, 11, 28)).toBe('2026-11-28')
  expect(toStoredDate(2019, 3)).toBe('2019-03-01')
  expect(toStoredDate(2008)).toBe('2008-01-01')
})

test('formato italiano secondo la precisione', () => {
  expect(formatReadDate('2026-11-28', 'day')).toBe('28 novembre 2026')
  expect(formatReadDate('2026-03-01', 'day')).toBe('1 marzo 2026')
  expect(formatReadDate('2019-03-01', 'month')).toBe('marzo 2019')
  expect(formatReadDate('2008-01-01', 'year')).toBe('2008')
})

test('anno di lettura', () => {
  expect(readYear('2026-01-01')).toBe(2026)
})

test('frase "letto" secondo la precisione', () => {
  expect(readSentence('2026-11-28', 'day')).toBe('Letto il 28 novembre 2026')
  expect(readSentence('2019-03-01', 'month')).toBe('Letto a marzo 2019')
  expect(readSentence('2008-01-01', 'year')).toBe('Letto nel 2008')
})

test('frase "letto": articoli e preposizioni dell’italiano', () => {
  expect(readSentence('2026-03-01', 'day')).toBe('Letto il 1º marzo 2026')
  expect(readSentence('2026-11-08', 'day')).toBe("Letto l'8 novembre 2026")
  expect(readSentence('2026-11-11', 'day')).toBe("Letto l'11 novembre 2026")
  expect(readSentence('2026-04-01', 'month')).toBe('Letto ad aprile 2026')
  expect(readSentence('2026-08-01', 'month')).toBe('Letto ad agosto 2026')
  expect(readSentence('2026-10-01', 'month')).toBe('Letto a ottobre 2026')
})

test('da quando un libro è in wishlist, dalla data di inserimento', () => {
  const at = (day: number) => new Date(2026, 10, day, 12, 0).toISOString()
  expect(wishlistSince(at(20))).toBe('In wishlist dal 20 novembre 2026')
  expect(wishlistSince(at(1))).toBe('In wishlist dal 1º novembre 2026')
  expect(wishlistSince(at(8))).toBe("In wishlist dall'8 novembre 2026")
  expect(wishlistSince(at(11))).toBe("In wishlist dall'11 novembre 2026")
})

test('data di inserimento illeggibile: nessuna data inventata', () => {
  expect(wishlistSince('c')).toBe('In wishlist')
  expect(wishlistSince('')).toBe('In wishlist')
})

test('data breve per le righe dell’elenco: l’anno sta già nell’intestazione', () => {
  expect(shortReadDate('2026-11-28', 'day')).toBe('28 nov')
  expect(shortReadDate('2026-03-01', 'day')).toBe('1 mar')
  expect(shortReadDate('2026-05-14', 'month')).toBe('mag')
  expect(shortReadDate('2008-01-01', 'year')).toBe('')
})
