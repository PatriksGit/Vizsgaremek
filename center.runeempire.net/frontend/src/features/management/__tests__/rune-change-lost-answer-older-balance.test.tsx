/**
 * Regression test. The bug it guards against:
 * a credit is on its way when the manager comes back to the tab, so the page asks the player again and gets the balance
 * from before the change. The credit lands, its answer is lost and the backend stays down: the popup must not give that
 * earlier balance as the present one, beside "Nézd meg az egyenleget ... mielőtt újra próbálod."
 */
import { focusManager } from '@tanstack/react-query'
import { act, cleanup, screen, waitFor } from '@testing-library/react'
import { AxiosError } from 'axios'
import { afterEach, expect, it } from 'vitest'

import { countFormat } from '@/lib/budapest'
import type { Reply } from '@/test/fakeBackend'
import { creditRunes, renderPlayerPage, STEVE } from '@/test/managementPlayer'
import { settle } from '@/test/settle'
import '@/test/toastMock'

afterEach(() => {
  cleanup()
  focusManager.setFocused(undefined)
})

const text = (node: HTMLElement) => node.textContent!.replace(/\s/g, ' ')
const BEFORE_12500 = `A módosítás előtt ${countFormat.format(12500).replace(/\s/g, ' ')} rúnája volt`

/** Credits 500 runes and loses the answer; `comeBack`: the manager returns to the tab while it is on its way. */
async function creditWithLostAnswer(comeBack: boolean) {
  let balance = 12500
  let down = false
  let asks = 0
  let lose: () => void = () => {}
  renderPlayerPage({
    'GET /management/players/Steve': (): Reply => {
      asks += 1
      if (down) return { status: 502, data: '' }
      // Each answer carries its own second, like a server's Date header.
      const date = new Date(Date.UTC(2026, 10, 26, 12, 0, asks)).toUTCString()
      return { status: 200, data: { data: { ...STEVE, runes: balance } }, headers: { date } }
    },
    'POST /management/players/Steve/runes': (config) =>
      new Promise<Reply>((_, reject) => {
        lose = () => {
          balance += 500
          down = true
          reject(new AxiosError('lost', AxiosError.ETIMEDOUT, config))
        }
      }),
  })
  const popup = await creditRunes()
  await screen.findByRole('button', { name: 'Jóváírás…' })

  if (comeBack) {
    const before = asks
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
    await waitFor(() => expect(asks).toBe(before + 1))
    await settle(50)
  }
  const before = asks
  await act(async () => lose())
  await waitFor(() => expect(text(popup)).toContain('Nem biztos, hogy a módosítás megtörtént.'))
  await waitFor(() => expect(asks).toBeGreaterThan(before))
  await settle(50)
  return text(popup)
}

it('repro: a balance asked while the lost change was on its way is not given as the present one', async () => {
  expect(await creditWithLostAnswer(true)).toContain(BEFORE_12500)
})

it('control: without coming back the old balance is marked as old', async () => {
  expect(await creditWithLostAnswer(false)).toContain(BEFORE_12500)
})
