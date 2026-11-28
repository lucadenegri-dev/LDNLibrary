import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { ReadPrecision } from '../lib/types'
import ReadDateField from './ReadDateField'

type Value = { date: string; precision: ReadPrecision }

function setup(initial: Value) {
  const onChange = vi.fn()
  function Harness() {
    const [value, setValue] = useState(initial)
    return (
      <ReadDateField
        value={value}
        onChange={(next) => {
          onChange(next)
          setValue(next)
        }}
      />
    )
  }
  render(<Harness />)
  const last = (): Value => onChange.mock.calls[onChange.mock.calls.length - 1][0]
  return { onChange, last, user: userEvent.setup() }
}

test('giorno esatto: mostra la data e la cambia', async () => {
  const { last } = setup({ date: '2026-11-28', precision: 'day' })
  const day = screen.getByLabelText('Giorno')
  expect(day).toHaveValue('2026-11-28')
  // Il selettore di data del telefono consegna la data intera in un colpo solo.
  fireEvent.change(day, { target: { value: '2026-10-05' } })
  expect(last()).toEqual({ date: '2026-10-05', precision: 'day' })
  expect(day).toHaveValue('2026-10-05')
})

test('precisione mese: salva il primo del mese', async () => {
  const { last, user } = setup({ date: '2026-11-28', precision: 'day' })
  await user.click(screen.getByRole('radio', { name: 'Solo mese' }))
  expect(last()).toEqual({ date: '2026-11-01', precision: 'month' })
  await user.selectOptions(screen.getByLabelText('Mese'), 'marzo')
  const year = screen.getByLabelText('Anno')
  await user.clear(year)
  await user.type(year, '2019')
  expect(last()).toEqual({ date: '2019-03-01', precision: 'month' })
  expect(screen.queryByLabelText('Giorno')).not.toBeInTheDocument()
})

test('precisione anno: salva il primo gennaio', async () => {
  const { last, user } = setup({ date: '2026-11-28', precision: 'day' })
  await user.click(screen.getByRole('radio', { name: 'Solo anno' }))
  const year = screen.getByLabelText('Anno')
  await user.clear(year)
  await user.type(year, '2008')
  expect(last()).toEqual({ date: '2008-01-01', precision: 'year' })
  expect(screen.queryByLabelText('Mese')).not.toBeInTheDocument()
})

test('mentre si digita l’anno non salva date monche', async () => {
  const { onChange, user } = setup({ date: '2026-01-01', precision: 'year' })
  const year = screen.getByLabelText('Anno')
  await user.clear(year)
  await user.type(year, '20')
  for (const [value] of onChange.mock.calls) expect(value.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  expect(onChange.mock.calls.every(([value]) => value.date === '2026-01-01')).toBe(true)
})

test('giorno cancellato: resta l’ultima data valida', async () => {
  const { onChange, user } = setup({ date: '2026-11-28', precision: 'day' })
  await user.clear(screen.getByLabelText('Giorno'))
  expect(onChange.mock.calls.every(([value]) => /^\d{4}-\d{2}-\d{2}$/.test(value.date))).toBe(true)
})
