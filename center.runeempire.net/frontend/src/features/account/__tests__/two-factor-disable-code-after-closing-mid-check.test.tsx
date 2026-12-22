/**
 * Regression test. The bug it guards against:
 * the switch-off popup closed (Esc) while its code was still being checked, and opened again: the lock of the first
 * code was still held, so the code typed now was never sent, without a word.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it } from 'vitest'

import { ACCOUNT } from '@/test/account'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'

import { renderSettings, twoFactorCard } from './settingsPage'

const WITH_2FA = { ...ACCOUNT, two_factor_enabled: true }

async function openAndTypeCode(code: string) {
  fireEvent.click(twoFactorCard().getByRole('button', { name: 'Kikapcsolás' }))
  const dialog = await screen.findByRole('alertdialog', { name: 'Kétlépcsős azonosítás kikapcsolása' })
  fireEvent.change(within(dialog).getByLabelText('6 jegyű kód'), { target: { value: code } })
  return dialog
}

it('a code typed after closing the popup mid-check is sent, though the first answer never came', async () => {
  const calls = installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: WITH_2FA } }),
    'POST /auth/two-factor/disable': () => new Promise<Reply>(() => {}),
  })
  const codesSent = () => calls.filter((call) => call === 'POST /auth/two-factor/disable').length
  renderSettings(WITH_2FA)

  const dialog = await openAndTypeCode('111111')
  await waitFor(() => expect(codesSent()).toBe(1))
  fireEvent.keyDown(dialog, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  await openAndTypeCode('222222')

  await waitFor(() => expect(codesSent()).toBe(2), { timeout: 1000 })
})
