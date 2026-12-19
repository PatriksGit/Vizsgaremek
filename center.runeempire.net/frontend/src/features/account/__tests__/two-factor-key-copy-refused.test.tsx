/**
 * Regression test (review 2026-12-19, A25-7). The bug it guards against:
 * "Másolás" beside the 2FA key fails without a word when the browser gives no clipboard (a refused permission, an old
 * browser): the player pastes whatever was on the clipboard before into the app. The same button on Management's player
 * page says "A másolás nem sikerült.".
 */
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

import { ACCOUNT, renderSettings, SECRET, twoFactorCard } from './settingsPage'

vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async () => 'data:image/png;base64,AA==') } }))

beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

/** Presses Másolás at the QR step, with a clipboard that takes the key or refuses it. */
async function copyKey(writeText: () => Promise<void>) {
  const clipboard = vi.fn(writeText)
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: clipboard }, configurable: true })
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'POST /auth/two-factor/setup': () => ({
      status: 200,
      data: { data: { secret: SECRET, otpauth_url: `otpauth://totp/RuneEmpire:Steve_01?secret=${SECRET}` } },
    }),
  })
  renderSettings()
  fireEvent.click(twoFactorCard().getByRole('button', { name: 'Bekapcsolás' }))
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.click(dialog.getByRole('button', { name: 'Tovább' }))
  await waitFor(() => expect(dialog.getByRole('button', { name: 'Másolás' }).hasAttribute('disabled')).toBe(false))
  fireEvent.click(dialog.getByRole('button', { name: 'Másolás' }))
  await waitFor(() => expect(clipboard).toHaveBeenCalledWith(SECRET))
  return dialog
}

it('repro: a refused copy of the key says so', async () => {
  const error = vi.spyOn(toast, 'error')
  await copyKey(() => Promise.reject(new Error('denied')))
  await waitFor(() => expect(error.mock.calls.map(([text]) => text)).toEqual(['A másolás nem sikerült.']), { timeout: 1000 })
})

it('control: a copied key says "Másolva" and no error', async () => {
  const error = vi.spyOn(toast, 'error')
  const dialog = await copyKey(() => Promise.resolve())
  expect(await dialog.findByRole('button', { name: 'Másolva' })).toBeTruthy()
  expect(error).not.toHaveBeenCalled()
})
