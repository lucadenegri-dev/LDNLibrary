import { render, screen } from '@testing-library/react'
import App from './App'

test('mostra il titolo Libreria', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Libreria' })).toBeInTheDocument()
})
