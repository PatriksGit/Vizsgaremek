/**
 * Regression test. The bug it guards against: the popup told a fresh answer from the one before a lost rune change by
 * the answer's Date header, which counts whole seconds. When the page had asked the player in the same second (the
 * manager came back to the tab), the fresh balance, with the change in it, read "A módosítás előtt … rúnája volt".
 */
import { focusManager } from '@tanstack/react-query'
import { act, waitFor } from '@testing-library/react'
import { AxiosError } from 'axios'
import { afterEach, expect, it } from 'vitest'

import { creditRunes, renderPlayerPage, STEVE } from '@/test/managementPlayer'
import { settle } from '@/test/settle'

afterEach(() => focusManager.setFocused(undefined))

/** The popup's text after a credit of 500 whose answer is lost; `dates`: the Date headers of the player's answers in order. */
async function popupAfterLostCredit(dates: string[]) {
  let balance = 12500
  let asks = 0
  let lose = () => {}
  renderPlayerPage({
    'GET /management/players/Steve': () => ({
      status: 200,
      data: { data: { ...STEVE, runes: balance } },
      headers: { date: dates[asks++] },
    }),
    'POST /management/players/Steve/runes': (config) =>
      new Promise((_, reject) => {
        lose = () => {
          balance += 500
          reject(new AxiosError('lost', AxiosError.ETIMEDOUT, config))
        }
      }),
  })
  const popup = await creditRunes()

  // The manager looks at another tab while it is on its way, and comes back: the page asks the player again.
  await act(async () => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
  })
  await waitFor(() => expect(asks).toBe(2))
  await act(async () => lose())
  await waitFor(() => expect(asks).toBe(3))
  await waitFor(() => expect(popup.textContent).toContain('Nem biztos, hogy a módosítás megtörtént.'))
  await settle(50)
  return popup.textContent!.replace(/\s/g, ' ')
}

it('the fresh balance reads as the present one, also when the answer before it came in the same second', async () => {
  const text = await popupAfterLostCredit(['Mon, 21 Dec 2026 10:00:00 GMT', 'Mon, 21 Dec 2026 10:05:00 GMT', 'Mon, 21 Dec 2026 10:05:00 GMT'])
  expect(text).toContain('Most 13 000 rúnája van')
})

it('and when it came a second earlier', async () => {
  const text = await popupAfterLostCredit(['Mon, 21 Dec 2026 10:00:00 GMT', 'Mon, 21 Dec 2026 10:05:00 GMT', 'Mon, 21 Dec 2026 10:05:01 GMT'])
  expect(text).toContain('Most 13 000 rúnája van')
})
