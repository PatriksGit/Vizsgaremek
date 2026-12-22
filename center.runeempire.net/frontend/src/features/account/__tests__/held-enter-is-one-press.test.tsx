/**
 * Regression test. The bug it guards against: Enter held down for half a second went on to whatever took the keyboard
 * next. On "Tovább" it ran past the QR step, and on "Jelszó módosítása" it sent the empty form it had just opened: both
 * greeted the player with red errors. A browser gives no click and no submit for a refused keydown; jsdom gives none for
 * any, so this checks the refusal.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { installFakeBackend } from '@/test/fakeBackend'

import { renderSettings, SECRET, twoFactorCard } from './settingsPage'

vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async () => 'data:image/png;base64,AA==') } }))

/** Whether the browser may act on this Enter. */
const enterWorks = (element: Element, repeat: boolean) => fireEvent.keyDown(element, { key: 'Enter', repeat })

function renderPage() {
  installFakeBackend({
    'POST /auth/two-factor/setup': () => ({ status: 200, data: { data: { secret: SECRET, otpauth_url: 'otpauth://totp/x' } } }),
  })
  renderSettings()
}

it('Enter held on "Tovább" does not go on to the next step', async () => {
  renderPage()
  fireEvent.click(twoFactorCard().getByRole('button', { name: 'Bekapcsolás' }))
  const next = within(await screen.findByRole('dialog')).getByRole('button', { name: 'Tovább' })
  expect(enterWorks(next, true)).toBe(false)
  expect(enterWorks(next, false)).toBe(true)
})

it('Enter held on "Jelszó módosítása" does not send the form it opened', async () => {
  renderPage()
  fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
  const field = screen.getByLabelText('Jelenlegi jelszó')
  await waitFor(() => expect(document.activeElement).toBe(field))
  expect(enterWorks(field, true)).toBe(false)
  expect(enterWorks(field, false)).toBe(true)
})

it('control: other held keys keep working in a field', () => {
  renderPage()
  fireEvent.click(screen.getByRole('button', { name: 'Jelszó módosítása' }))
  expect(fireEvent.keyDown(screen.getByLabelText('Jelenlegi jelszó'), { key: 'Backspace', repeat: true })).toBe(true)
})
