/** A field's error stands right under its input and is read first; the rules stay, below it (under them it was 138 px away). */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'

import { TextField } from '@/features/auth/fields'

afterEach(cleanup)

it('puts the error before the hint, on screen and for a screen reader', () => {
  render(<TextField label="Új jelszó" description="8–64 karakter" error="Adj meg egy jelszót." />)
  const error = screen.getByText('Adj meg egy jelszót.')
  const hint = screen.getByText('8–64 karakter')
  expect(error.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(screen.getByLabelText('Új jelszó').getAttribute('aria-describedby')).toBe(`${error.id} ${hint.id}`)
})
