/**
 * Regression test. The bug it guards against: in the 2FA setup popup a keyboard user lost their place twice.
 * "Vissza" from the QR step was taken off the page with the focus on it ("Mégse" was another button), and "Tovább",
 * pressed before the secret was here, got disabled under the focus. Both left the focus on <body> (seen in a browser).
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'

import { renderSettings, SECRET, twoFactorCard } from './settingsPage'

vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async () => 'data:image/png;base64,AA==') } }))

const READY: Reply = { status: 200, data: { data: { secret: SECRET, otpauth_url: 'otpauth://totp/x' } } }
const KEY = 'JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP'

/** The setup popup at step 1; the server gives the secret when `setup` resolves. */
async function openSetup(setup: Promise<Reply> = Promise.resolve(READY)) {
  installFakeBackend({ 'POST /auth/two-factor/setup': () => setup })
  renderSettings()
  fireEvent.click(twoFactorCard().getByRole('button', { name: 'Bekapcsolás' }))
  return within(await screen.findByRole('dialog'))
}

/** Pressed from the keyboard. A browser takes the focus off a button that gets disabled; jsdom leaves it there. */
function press(button: HTMLElement) {
  button.focus()
  fireEvent.click(button)
  if (button.matches(':disabled')) button.blur()
}

const focused = () => document.activeElement?.textContent

it('"Vissza" from the QR step leaves the focus on the button in its place', async () => {
  const dialog = await openSetup()
  press(dialog.getByRole('button', { name: 'Tovább' }))
  await dialog.findByText(KEY)
  press(dialog.getByRole('button', { name: 'Vissza' }))
  expect(dialog.getByRole('heading', { name: 'Telepíts egy hitelesítő alkalmazást' })).toBeTruthy()
  expect(focused()).toBe('Mégse')
  // Enter still held down from "Vissza" does not press "Mégse": a repeated keydown is refused, so it gives no click.
  const cancel = dialog.getByRole('button', { name: 'Mégse' })
  expect(fireEvent.keyDown(cancel, { key: 'Enter', repeat: true })).toBe(false)
  expect(fireEvent.keyDown(cancel, { key: 'Enter' })).toBe(true)
})

it('"Tovább" keeps the focus while the secret is on its way, and works once it is here', async () => {
  let answer: (reply: Reply) => void = () => {}
  const dialog = await openSetup(new Promise((resolve) => (answer = resolve)))
  press(dialog.getByRole('button', { name: 'Tovább' }))
  expect(focused()).toBe('Tovább')
  // Waiting: a press does nothing yet.
  press(dialog.getByRole('button', { name: 'Tovább' }))
  expect(dialog.getByRole('heading', { name: 'Olvasd be a QR-kódot' })).toBeTruthy()

  answer(READY)
  await dialog.findByText(KEY)
  press(dialog.getByRole('button', { name: 'Tovább' }))
  await waitFor(() => expect(dialog.getByRole('heading', { name: 'Írd be a kódot' })).toBeTruthy())
})

it('control: "Vissza" from the code step keeps the focus', async () => {
  const dialog = await openSetup()
  press(dialog.getByRole('button', { name: 'Tovább' }))
  await dialog.findByText(KEY)
  press(dialog.getByRole('button', { name: 'Tovább' }))
  press(dialog.getByRole('button', { name: 'Vissza' }))
  expect(focused()).toBe('Vissza')
})
