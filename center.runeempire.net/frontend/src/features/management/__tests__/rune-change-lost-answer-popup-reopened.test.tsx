/**
 * Regression test. The bug it guards against: a credit lands, its answer is lost and the backend stays down, so the page
 * still holds the balance from before. The popup says so, but the manager closes it to look at the tile, as it asks, and
 * opened again it gave that old balance as the present one ("Most 12 500 rúnája van"): the manager credits a second time.
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { AxiosError } from 'axios'
import { expect, it } from 'vitest'

import type { Reply } from '@/test/fakeBackend'
import { creditRunes, ok, openRunePopup, renderPlayerPage, STEVE } from '@/test/managementPlayer'
import { settle } from '@/test/settle'

type Router = ReturnType<typeof renderPlayerPage>['router']

const DOWN: Reply = { status: 502, data: '' }

async function closePopup(popup: HTMLElement) {
  fireEvent.click(within(popup).getByRole('button', { name: 'Mégse' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

/** Goes back to the players' list and returns to the page. */
async function leaveAndReturn(popup: HTMLElement, router: Router) {
  await closePopup(popup)
  await act(() => router.navigate(-1))
  await screen.findByRole('heading', { name: 'Lista' })
  await act(() => router.navigate(1))
  await settle(50)
}

/** Credits 500 runes and loses the answer, closes the popup with `away` and opens it again; `downAfter`: the backend stays down. */
async function reopenedAfterLostCredit(downAfter: boolean, away: (popup: HTMLElement, router: Router) => Promise<void> = closePopup) {
  let balance = 12500
  let down = false
  let asksAfter = 0
  const { router } = renderPlayerPage({
    'GET /management/players/Steve': () => {
      if (balance !== 12500) asksAfter += 1
      return down ? DOWN : ok({ ...STEVE, runes: balance })
    },
    'GET /management/actions': () => (down ? DOWN : { status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'POST /management/players/Steve/runes': (config) => {
      balance += 500
      down = downAfter
      throw new AxiosError('lost', AxiosError.ETIMEDOUT, config)
    },
  })
  const popup = await creditRunes()
  await waitFor(() => expect(popup.textContent).toContain('Nem biztos, hogy a módosítás megtörtént.'))
  await waitFor(() => expect(asksAfter).toBe(1))
  await settle(50)

  await away(popup, router)
  return (await openRunePopup()).textContent!.replace(/\s/g, ' ')
}

it.each([
  ['the popup', closePopup],
  ['the page', leaveAndReturn],
])('%s opened again does not give the balance from before the lost change as the present one', async (_what, away) => {
  const text = await reopenedAfterLostCredit(true, away)
  expect(text).not.toContain('Most 12 500 rúnája van')
  expect(text).toContain('A módosítás előtt 12 500 rúnája volt')
})

it('once the page could ask again it shows the real balance', async () => {
  expect(await reopenedAfterLostCredit(false)).toContain('Most 13 000 rúnája van')
})
