/**
 * Regression test. The bug it guards against:
 * a rune change whose answer is lost (a dropped connection) asks the player again; when that answer has no
 * balance (RunePoints unreadable for a moment: runes null, unavailable ['runes']), the Rúna tile switches to the dash,
 * and the change popup -- rendered inside the tile -- unmounts with its "Nem biztos, hogy a módosítás megtörtént..."
 * line: the manager is left with no word on whether the runes changed.
 */
import { screen, waitFor } from '@testing-library/react'
import { AxiosError } from 'axios'
import { expect, it } from 'vitest'

import type { ManagementPlayerResponse } from '@/features/management/players/playersApi'
import { countFormat } from '@/lib/budapest'
import { creditRunes, renderPlayerPage, STEVE } from '@/test/managementPlayer'
import '@/test/toastMock'

const UNKNOWN = 'Nem biztos, hogy a módosítás megtörtént. Nézd meg az egyenleget és a Naplót, mielőtt újra próbálod.'

/** `after`: the player as the refetch after the lost answer gives it. */
async function loseTheAnswer(after: ManagementPlayerResponse) {
  let sent = false
  renderPlayerPage({
    'GET /management/players/Steve': () => ({ status: 200, data: { data: sent ? after : STEVE } }),
    'POST /management/players/Steve/runes': (config) => {
      sent = true
      throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config)
    },
  })
  await creditRunes()
  // The refetch after the failure has landed: the tile shows its answer.
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
}

it('repro: the popup and its unknown-outcome line stay when the refetch has no balance', async () => {
  await loseTheAnswer({ ...STEVE, runes: null, unavailable: ['runes'] })
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Rúna módosítása' })).toBeNull())
  // The manager must still be told that the change may have landed.
  expect(screen.queryByText(UNKNOWN)).not.toBeNull()
})

it('control: the same path without the trigger', async () => {
  await loseTheAnswer({ ...STEVE, runes: 13000 })
  await waitFor(() => expect(document.body.textContent).toContain(countFormat.format(13000)))
  expect(screen.queryByText(UNKNOWN)).not.toBeNull()
})
