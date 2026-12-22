/**
 * Regression test.
 * The 2FA setup dialog closed (Esc, the X, a tap beside it) while the code is being
 * checked. The dialog resets on close, then the late answer sets done = true on the closed,
 * still-mounted dialog. Switching 2FA off and on again later opens straight on the
 * "Kétlépcsős azonosítás bekapcsolva" success screen, while 2FA is off.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { ACCOUNT } from '@/test/account'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'

import '@/test/toastMock'
import { openSetupAndTypeCode, renderSettings, SECRET, twoFactorCard } from './settingsPage'

vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async (url: string) => `data:image/png;base64,${btoa(url)}`) } }))

const OTPAUTH = `otpauth://totp/RuneEmpire:Steve_01?secret=${SECRET}&issuer=RuneEmpire`

function renderPage() {
  let release: (reply: Reply) => void = () => {}
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'POST /auth/two-factor/setup': () => ({ status: 200, data: { data: { secret: SECRET, otpauth_url: OTPAUTH } } }),
    // The code check is slow: the test decides when it answers.
    'POST /auth/two-factor/enable': () => new Promise<Reply>((resolve) => (release = resolve)),
    'POST /auth/two-factor/disable': () => ({ status: 204 }),
  })
  renderSettings()
  return { answerEnable: () => release({ status: 204 }) }
}

async function switchOffThenOpenSetupAgain() {
  await waitFor(() => expect(twoFactorCard().getByText('Bekapcsolva')).toBeTruthy())
  fireEvent.click(twoFactorCard().getByRole('button', { name: 'Kikapcsolás' }))
  const off = await screen.findByRole('alertdialog', { name: 'Kétlépcsős azonosítás kikapcsolása' })
  fireEvent.change(within(off).getByLabelText('6 jegyű kód'), { target: { value: '654321' } })
  await waitFor(() => expect(twoFactorCard().getByText('Kikapcsolva')).toBeTruthy())
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

  fireEvent.click(twoFactorCard().getByRole('button', { name: 'Bekapcsolás' }))
  return screen.findByRole('dialog')
}

it('repro: closing the setup while the code is checked does not leave a success screen for the next setup', async () => {
  const { answerEnable } = renderPage()
  const dialog = await openSetupAndTypeCode()

  fireEvent.keyDown(dialog, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  answerEnable()

  const again = await switchOffThenOpenSetupAgain()
  expect(within(again).queryByRole('heading', { name: 'Kétlépcsős azonosítás bekapcsolva' })).toBeNull()
  expect(within(again).getByRole('heading', { name: 'Telepíts egy hitelesítő alkalmazást' })).toBeTruthy()
})

it('control: a setup finished with Kész starts over at step 1 next time', async () => {
  const { answerEnable } = renderPage()
  await openSetupAndTypeCode()
  answerEnable()
  fireEvent.click(await screen.findByRole('button', { name: 'Kész' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

  const again = await switchOffThenOpenSetupAgain()
  expect(within(again).queryByRole('heading', { name: 'Kétlépcsős azonosítás bekapcsolva' })).toBeNull()
  expect(within(again).getByRole('heading', { name: 'Telepíts egy hitelesítő alkalmazást' })).toBeTruthy()
})
