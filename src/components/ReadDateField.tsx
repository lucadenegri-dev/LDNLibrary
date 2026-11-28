import { useEffect, useId, useState } from 'react'
import { dateParts, monthName, toStoredDate } from '../lib/readDate'
import type { ReadPrecision } from '../lib/types'

type Value = { date: string; precision: ReadPrecision }
type Props = { value: Value; onChange: (value: Value) => void }

const PRECISIONS: { value: ReadPrecision; label: string }[] = [
  { value: 'day', label: 'Giorno esatto' },
  { value: 'month', label: 'Solo mese' },
  { value: 'year', label: 'Solo anno' },
]
const MONTH_NUMBERS = Array.from({ length: 12 }, (_, index) => index + 1)

/** Quando è stato letto il libro: giorno preciso, oppure solo mese o solo anno per i ricordi più lontani. */
export default function ReadDateField({ value, onChange }: Props) {
  const groupName = useId()
  const { year, month } = dateParts(value.date)
  // L'anno si digita cifra per cifra: si tiene il testo a parte e si salva solo quando è completo.
  const [yearText, setYearText] = useState(String(year))
  useEffect(() => setYearText(String(year)), [year])

  function changePrecision(precision: ReadPrecision) {
    const parts = dateParts(value.date)
    const date =
      precision === 'day'
        ? value.date
        : precision === 'month'
          ? toStoredDate(parts.year, parts.month)
          : toStoredDate(parts.year)
    onChange({ date, precision })
  }

  function changeYear(text: string) {
    setYearText(text)
    if (!/^\d{4}$/.test(text)) return
    const nextYear = Number(text)
    onChange({
      date: value.precision === 'month' ? toStoredDate(nextYear, month) : toStoredDate(nextYear),
      precision: value.precision,
    })
  }

  return (
    <fieldset className="field read-date">
      <legend>Quando l'hai letto</legend>
      <div className="segmented">
        {PRECISIONS.map((option) => (
          <label key={option.value}>
            <input
              type="radio"
              name={groupName}
              checked={value.precision === option.value}
              onChange={() => changePrecision(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>

      <div className="read-date-inputs">
        {value.precision === 'day' && (
          <input
            type="date"
            aria-label="Giorno"
            value={value.date}
            onChange={(event) => {
              // Un campo data svuotato non è una data: si tiene l'ultima valida.
              if (/^\d{4}-\d{2}-\d{2}$/.test(event.target.value)) {
                onChange({ date: event.target.value, precision: 'day' })
              }
            }}
          />
        )}
        {value.precision === 'month' && (
          <select
            aria-label="Mese"
            value={month}
            onChange={(event) =>
              onChange({ date: toStoredDate(year, Number(event.target.value)), precision: 'month' })
            }
          >
            {MONTH_NUMBERS.map((number) => (
              <option key={number} value={number}>
                {monthName(number)}
              </option>
            ))}
          </select>
        )}
        {value.precision !== 'day' && (
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            aria-label="Anno"
            value={yearText}
            onChange={(event) => changeYear(event.target.value.replace(/\D/g, ''))}
          />
        )}
      </div>
    </fieldset>
  )
}
