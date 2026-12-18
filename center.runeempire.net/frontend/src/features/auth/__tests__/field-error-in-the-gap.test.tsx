/** The rules under an input stay where they are when it is refused; what is wrong comes under them, and is read first. */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'

import { TextField } from '@/features/auth/fields'

afterEach(cleanup)

it('puts the error under the hint, where it moves nothing, and reads it before the hint', () => {
  render(<TextField label="Új jelszó" description="8–64 karakter" error="Adj meg egy jelszót." />)
  const error = screen.getByText('Adj meg egy jelszót.')
  const hint = screen.getByText('8–64 karakter')
  expect(hint.compareDocumentPosition(error) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(screen.getByLabelText('Új jelszó').getAttribute('aria-describedby')).toBe(`${error.id} ${hint.id}`)
  // Its 16 px line and its 4 px step up take no height (-mt-1 -mb-5): jsdom has no layout, so the classes are the check.
  expect(error.className).toContain('-mt-1 -mb-5')
  expect(error.className).toContain('leading-4')
})
