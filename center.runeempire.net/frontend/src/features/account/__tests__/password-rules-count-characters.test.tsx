/**
 * Regression test. The bug it guards against:
 * the Beállítások checklist's "8–64 karakter" line counts UTF-16 units (value.length), not characters:
 * four emoji (4 characters, 8 units) tick it, while the backend (PlayablePassword, mb_strlen) and the line's own text
 * count characters.
 */
import { fireEvent, screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import { ACCOUNT } from '@/test/account'
import { installFakeBackend } from '@/test/fakeBackend'

import { renderSettings } from './settingsPage'

function renderPage() {
  installFakeBackend({ 'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }) })
  renderSettings()
  fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
}

/** The length line as a screen reader reads it: its label and "– teljesül" / "– még nem teljesül". */
function lengthLine(newPassword: string) {
  fireEvent.change(screen.getByLabelText('Új jelszó'), { target: { value: newPassword } })
  return screen.getByText('8–64 karakter').parentElement?.textContent
}

it('repro: four emoji do not meet the 8–64 karakter line', () => {
  renderPage()
  // 4 characters: too short.
  expect(lengthLine('😀😀😀😀')).toContain('még nem teljesül')
})

it('control: the same path without the trigger', () => {
  renderPage()
  expect(lengthLine('abcd')).toContain('még nem teljesül')
})
