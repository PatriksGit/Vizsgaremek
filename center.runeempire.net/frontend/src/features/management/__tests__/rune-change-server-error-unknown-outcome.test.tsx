/**
 * Regression test. The bug it guards against:
 * the backend commits the rune change, then fails while building its answer and answers 500
 * server_error: ChangePlayerRunesController runs FindManagementPlayerDetails after the commit, whose sameIpAccounts()
 * Auth read on mysql-global is not inside rescue() (the rank, runes and punishments reads are); or MySQL drops in the
 * RunePoints commit itself (ChangeAccountRunes' "Accepted limit": the runes changed, the request fails). The change stands, yet the popup shows a plain
 * error ("Váratlan hiba történt.") instead of "Nem biztos, hogy a módosítás megtörtént...", so the manager may send it
 * again: a second credit.
 */
import { screen, waitFor, within } from '@testing-library/react'
import { AxiosError } from 'axios'
import { expect, it } from 'vitest'

import type { Handler, Reply } from '@/test/fakeBackend'
import { creditRunes, renderPlayerPage, STEVE } from '@/test/managementPlayer'
import '@/test/toastMock'

const UNKNOWN = 'Nem biztos, hogy a módosítás megtörtént. Nézd meg az egyenleget és a Naplót, mielőtt újra próbálod.'

function renderWith(runes: Handler) {
  let balance = 12500
  renderPlayerPage({
    'GET /management/players/Steve': () => ({ status: 200, data: { data: { ...STEVE, runes: balance } } }),
    'POST /management/players/Steve/runes': (config) => {
      // RunePointsWriter committed the credit.
      balance += 500
      return runes(config)
    },
  })
}

async function sendCredit() {
  const popup = await creditRunes()
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  return popup
}

it('repro: a coded 5xx after the commit says the outcome is unknown, not "try again"', async () => {
  // The answer after the commit failed: Laravel's generic 500 body.
  renderWith((): Reply => ({ status: 500, data: { message: 'Server Error', code: 'server_error' } }))
  const popup = await sendCredit()
  await waitFor(() => expect(within(popup).getAllByRole('alert').length).toBeGreaterThan(0))
  expect(within(popup).getAllByRole('alert').map((line) => line.textContent)).toEqual([UNKNOWN])
})

it('control: the same path without the trigger', async () => {
  // The same committed change whose answer was lost on the way (a timeout).
  renderWith((config) => {
    throw new AxiosError('lost', AxiosError.ETIMEDOUT, config)
  })
  const popup = await sendCredit()
  await waitFor(() => expect(within(popup).getAllByRole('alert').length).toBeGreaterThan(0))
  expect(within(popup).getAllByRole('alert').map((line) => line.textContent)).toEqual([UNKNOWN])
})
