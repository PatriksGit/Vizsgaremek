/**
 * Regression test. The bug it guards against: a rune change was lost and did not land, and the page's fresh answer came
 * in the same second as the one before it, so the two were alike in everything. TanStack then keeps the old object, and
 * the popup went on saying that no fresh data had come.
 */
import { focusManager } from '@tanstack/react-query'
import { act, waitFor } from '@testing-library/react'
import { AxiosError } from 'axios'
import { afterEach, expect, it } from 'vitest'

import { creditRunes, renderPlayerPage, STEVE } from '@/test/managementPlayer'
import { settle } from '@/test/settle'

afterEach(() => focusManager.setFocused(undefined))

/** The popup's text after a credit that never landed; `dates`: the Date headers of the player's answers in order. */
async function popupAfterLostCredit(dates: string[]) {
  let asks = 0
  let lose = () => {}
  renderPlayerPage({
    'GET /management/players/Steve': () => ({ status: 200, data: { data: { ...STEVE } }, headers: { date: dates[asks++] } }),
    'POST /management/players/Steve/runes': (config) =>
      new Promise((_, reject) => {
        lose = () => reject(new AxiosError('lost', AxiosError.ERR_NETWORK, config))
      }),
  })
  const popup = await creditRunes()

  // The manager comes back to the tab while it is on its way: the page asks the player again.
  await act(async () => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
  })
  await waitFor(() => expect(asks).toBe(2))
  await settle(20)
  await act(async () => lose())
  await waitFor(() => expect(asks).toBe(3))
  await waitFor(() => expect(popup.textContent).toContain('Nem biztos, hogy a módosítás megtörtént.'))
  await settle(50)
  return popup.textContent!.replace(/\s/g, ' ')
}

it('an unchanged balance that came fresh in the same second reads as the present one', async () => {
  const text = await popupAfterLostCredit(['Mon, 21 Dec 2026 10:00:00 GMT', 'Mon, 21 Dec 2026 10:05:00 GMT', 'Mon, 21 Dec 2026 10:05:00 GMT'])
  expect(text).toContain('Most 12 500 rúnája van')
})

it('and a second later', async () => {
  const text = await popupAfterLostCredit(['Mon, 21 Dec 2026 10:00:00 GMT', 'Mon, 21 Dec 2026 10:05:00 GMT', 'Mon, 21 Dec 2026 10:05:01 GMT'])
  expect(text).toContain('Most 12 500 rúnája van')
})
