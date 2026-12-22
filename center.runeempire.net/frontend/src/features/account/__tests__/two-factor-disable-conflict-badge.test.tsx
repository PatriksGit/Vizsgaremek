/**
 * The server says 2FA is already in the other state (409 two_factor.not_enabled /
 * two_factor.already_enabled: another tab, or staff switched it off by hand). The dialog showed the
 * message, but the row's badge kept the stale state ("Bekapcsolva" while 2FA is off) until a later
 * /auth/me refetch: only a 204 writes the state into the cached account.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { ACCOUNT } from '@/test/account'
import { installFakeBackend, type Reply } from '@/test/fakeBackend'

import { toastMock } from '@/test/toastMock'
import { renderSettings } from './settingsPage'

vi.mock('qrcode', () => ({ default: { toDataURL: vi.fn(async (url: string) => `data:image/png;base64,${btoa(url)}`) } }))

const NOT_ENABLED: Reply = { status: 409, data: { message: 'A kétlépcsős azonosítás nincs bekapcsolva.', code: 'two_factor.not_enabled' } }

function renderPage(enabled: boolean, routes: Record<string, () => Reply>) {
  const account = { ...ACCOUNT, two_factor_enabled: enabled }
  installFakeBackend({ 'GET /auth/me': () => ({ status: 200, data: { data: account } }), ...routes })
  renderSettings(account)
}

// hidden: an open modal dialog hides the page from the accessibility tree.
const card = () => within(screen.getByRole('region', { name: 'Kétlépcsős azonosítás', hidden: true }))

async function switchOffWithCode() {
  fireEvent.click(card().getByRole('button', { name: 'Kikapcsolás' }))
  const dialog = await screen.findByRole('alertdialog', { name: 'Kétlépcsős azonosítás kikapcsolása' })
  fireEvent.change(within(dialog).getByLabelText('6 jegyű kód'), { target: { value: '123456' } })
  return dialog
}

it('"nincs bekapcsolva" from the server switches the badge to Kikapcsolva', async () => {
  renderPage(true, { 'POST /auth/two-factor/disable': () => NOT_ENABLED })
  await switchOffWithCode()
  await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith('A kétlépcsős azonosítás nincs bekapcsolva.', expect.anything()))

  expect(card().queryByText('Kikapcsolva')).not.toBeNull()
})

it('control: a switch-off the server accepts switches the badge to Kikapcsolva', async () => {
  renderPage(true, { 'POST /auth/two-factor/disable': () => ({ status: 204 }) })
  await switchOffWithCode()

  await waitFor(() => expect(card().queryByText('Kikapcsolva')).not.toBeNull())
})
