/**
 * Regression test. The bug it guards against:
 * the 2FA setup asks its secret once, as the popup opens. When that one request fails (a timeout, a 429, a short
 * outage), step 2 shows the message and a dead Tovább: the server may be back a second later, but nothing in the popup
 * asks it again. Every other failed part of the site offers "Újrapróbálás" (LoadError).
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { ACCOUNT } from '@/test/account'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'

import { renderSettings, SECRET, twoFactorCard } from './settingsPage'

vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async () => 'data:image/png;base64,AA==') } }))

const KEY = 'JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP'
const WORKS: Reply = {
  status: 200,
  data: { data: { secret: SECRET, otpauth_url: `otpauth://totp/RuneEmpire:Steve_01?secret=${SECRET}&issuer=RuneEmpire` } },
}

/** Opens the setup over these answers, one per request (the last one stays), and goes to the QR step. */
async function openQrStep(...answers: Reply[]) {
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'POST /auth/two-factor/setup': () => (answers.length > 1 ? answers.shift()! : answers[0]),
  })
  renderSettings()
  fireEvent.click(twoFactorCard().getByRole('button', { name: 'Bekapcsolás' }))
  const dialog = within(await screen.findByRole('dialog'))
  fireEvent.click(dialog.getByRole('button', { name: 'Tovább' }))
  return dialog
}

it('repro: after a failed setup the player can ask for the QR code again in the popup', async () => {
  const dialog = await openQrStep({ status: 502 }, WORKS)
  await dialog.findByText('A szerver most nem érhető el, próbáld újra később.')

  // The server works again: the player tries every way the step offers.
  const retry = dialog.queryByRole('button', { name: 'Újrapróbálás' })
  if (retry) fireEvent.click(retry)
  else {
    fireEvent.click(dialog.getByRole('button', { name: 'Vissza' }))
    fireEvent.click(dialog.getByRole('button', { name: 'Tovább' }))
  }

  await waitFor(() => expect(dialog.queryByText(KEY)?.textContent).toBe(KEY), { timeout: 1000 })
  expect(dialog.getByRole('button', { name: 'Tovább' }).getAttribute('aria-disabled')).not.toBe('true')
})

it('control: a setup that answers shows the key and lets the player go on', async () => {
  const dialog = await openQrStep(WORKS)
  expect(await dialog.findByText(KEY)).toBeTruthy()
  expect(dialog.getByRole('button', { name: 'Tovább' }).getAttribute('aria-disabled')).not.toBe('true')
})
