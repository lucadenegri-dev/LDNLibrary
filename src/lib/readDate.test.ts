import { formatReadDate, readYear, toStoredDate, todayLocal } from './readDate'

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
