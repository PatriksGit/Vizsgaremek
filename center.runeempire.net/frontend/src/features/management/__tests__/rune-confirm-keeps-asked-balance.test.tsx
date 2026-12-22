/**
 * Regression test. The bug it guards against:
 * the confirm counts its "Egyenleg" line from the balance on the page, not from the one the question was asked
 * with: when the refetch on focus brings the credited balance before the POST answers, it shows a change twice as large.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { askRuneChange, confirmButton, held, ok, playerLoaded, renderPlayerPage, STEVE } from '@/test/managementPlayer'
import { settle } from '@/test/settle'
import '@/test/toastMock'

const balanceLine = () => screen.getByRole('alertdialog').textContent?.match(/Egyenleg: (.*) rúna/)?.[1].replace(/\s/g, '')

async function sendThenRefetch(focus: boolean) {
  let balance = 12500
  let asks = 0
  renderPlayerPage({
    'GET /management/players/Steve': () => {
      asks++
      return ok({ ...STEVE, runes: balance })
    },
    'POST /management/players/Steve/runes': () => {
      balance = 13000
      return held().reply
    },
  })
  await playerLoaded()
  await askRuneChange()
  fireEvent.click(await confirmButton('Jóváírás'))
  await waitFor(() => expect(balance).toBe(13000))
  if (focus) {
    act(() => void window.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect(asks).toBe(2))
  }
  await settle(50)
}

it('the confirm keeps the balance it asked with', async () => {
  await sendThenRefetch(true)
  expect(balanceLine()).toBe('12500→13000')
})

it('without a refetch it shows the same', async () => {
  await sendThenRefetch(false)
  expect(balanceLine()).toBe('12500→13000')
})
