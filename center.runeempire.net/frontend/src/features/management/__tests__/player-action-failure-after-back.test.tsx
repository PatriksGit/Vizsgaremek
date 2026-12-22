/**
 * Regression test. The bug it guards against:
 * the manager confirms a staff action and goes Back (the browser's own button) before the answer. A change that
 * failed, or whose outcome is not known, says nothing at all: the manager believes it was done.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import type { Reply } from '@/test/fakeBackend'
import { confirmButton, creditRunes, playerLoaded, renderPlayerPage } from '@/test/managementPlayer'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

async function confirmEmail() {
  fireEvent.click(screen.getByRole('button', { name: 'Módosítás: e-mail' }))
  fireEvent.change(screen.getByLabelText('Új e-mail-cím'), { target: { value: 'uj@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  fireEvent.click(await confirmButton('Átírás'))
}

async function confirmTwoFactor() {
  fireEvent.click(screen.getByRole('button', { name: 'Kikapcsolás' }))
  fireEvent.click(await confirmButton('Kikapcsolás'))
}

const DOWN: Reply = { status: 503, data: { message: 'Az adatbázis most nem érhető el.', code: 'database_down' } }
const TAKEN: Reply = {
  status: 422,
  data: { message: 'Ez az e-mail-cím már foglalt.', code: 'validation_failed', errors: { email: ['Ez az e-mail-cím már foglalt.'] } },
}

const ACTIONS = [
  { name: 'runes', call: 'POST /management/players/Steve/runes', confirm: creditRunes, reply: DOWN },
  { name: 'e-mail', call: 'PUT /management/players/Steve/email', confirm: confirmEmail, reply: DOWN },
  { name: 'e-mail (taken)', call: 'PUT /management/players/Steve/email', confirm: confirmEmail, reply: TAKEN },
  { name: '2FA', call: 'DELETE /management/players/Steve/two-factor', confirm: confirmTwoFactor, reply: DOWN },
]

/** The action is answered with its `reply` after the manager went Back, or while they stayed. Gives what they were told. */
async function failed({ call, confirm, reply }: (typeof ACTIONS)[number], back: boolean) {
  let release: () => void = () => {}
  const { calls, router } = renderPlayerPage({
    [call]: () =>
      new Promise<Reply>((resolve) => {
        release = () => resolve(reply)
      }),
  })
  await playerLoaded()
  await confirm()
  await waitFor(() => expect(calls).toContain(call))
  if (back) {
    await act(() => router.navigate(-1))
    await screen.findByRole('heading', { name: 'Lista' })
  }
  await act(async () => release())
  await settle(50)
  const alerts = screen.queryAllByRole('alert', { hidden: true }).map((line) => line.textContent)
  return [...toastMock.error.mock.calls.map(([message]) => message as string), ...alerts].filter(Boolean)
}

it.each(ACTIONS)('a failed $name change after Back is said', async (action) => {
  expect(await failed(action, true)).not.toEqual([])
})

it.each(ACTIONS)('a failed $name change is said on the page', async (action) => {
  expect(await failed(action, false)).not.toEqual([])
})
