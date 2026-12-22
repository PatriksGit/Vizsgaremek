/**
 * Regression test.
 * The same late answer in TwoFactorDisableDialog. Closed (Mégse, Esc) while the
 * code is checked, the dialog resets on close; the late 422 then puts "Hibás kód…" on the
 * closed form, and the next opening greets the player with that error before they typed anything.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it } from 'vitest'

import { ACCOUNT as STEVE } from '@/test/account'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'

import { renderSettings, twoFactorCard } from './settingsPage'

const WRONG = 'Hibás kód. Írd be az app mostani kódját.'
const ACCOUNT = { ...STEVE, two_factor_enabled: true }

function renderPage() {
  let release: ((reply: Reply) => void) | null = null
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: ACCOUNT } }),
    'POST /auth/two-factor/disable': () => new Promise<Reply>((resolve) => (release = resolve)),
  })
  renderSettings(ACCOUNT)
  return {
    answerDisable: async (reply: Reply) => {
      await waitFor(() => expect(release).not.toBeNull())
      release?.(reply)
    },
  }
}

const wrongCode: Reply = { status: 422, data: { message: WRONG, code: 'validation_failed', errors: { code: [WRONG] } } }

async function openAndTypeCode() {
  fireEvent.click(twoFactorCard().getByRole('button', { name: 'Kikapcsolás' }))
  const dialog = await screen.findByRole('alertdialog', { name: 'Kétlépcsős azonosítás kikapcsolása' })
  fireEvent.change(within(dialog).getByLabelText('6 jegyű kód'), { target: { value: '111111' } })
  await within(dialog).findByRole('button', { name: 'Kikapcsolás…' })
  return dialog
}

it('repro: a late wrong-code answer after closing is not shown on the next opening', async () => {
  const { answerDisable } = renderPage()
  const dialog = await openAndTypeCode()
  fireEvent.keyDown(dialog, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())

  await answerDisable(wrongCode)
  await new Promise((resolve) => setTimeout(resolve, 100))

  fireEvent.click(twoFactorCard().getByRole('button', { name: 'Kikapcsolás' }))
  const again = await screen.findByRole('alertdialog')
  expect(within(again).queryByText(WRONG)).toBeNull()
})

it('control: a wrong code with the dialog open says why', async () => {
  const { answerDisable } = renderPage()
  const dialog = await openAndTypeCode()

  await answerDisable(wrongCode)

  expect(await within(dialog).findByText(WRONG)).toBeTruthy()
})
