/**
 * Regression test. The bug it guards against:
 * a rune change whose answer is lost says "Nézd meg az egyenleget és a Naplót, mielőtt újra próbálod.", and the page
 * asks the player again. When that ask fails too (the backend is still down), the popup goes on saying "Most 12 500
 * rúnája van", the balance from BEFORE the change, as if it were the answer to "nézd meg": the manager credits again.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { AxiosError } from 'axios'
import { expect, it } from 'vitest'

import { countFormat } from '@/lib/budapest'
import type { Reply } from '@/test/fakeBackend'
import { creditRunes, renderPlayerPage, STEVE } from '@/test/managementPlayer'
import { settle } from '@/test/settle'
import '@/test/toastMock'

const DOWN: Reply = { status: 502, data: '' }
const text = (node: HTMLElement) => node.textContent!.replace(/\s/g, ' ')
const runes = (amount: number) => countFormat.format(amount).replace(/\s/g, ' ')

/** Credits 500 runes; the change lands, its answer is lost. `downAfter`: the backend does not answer after it either. */
async function creditWithLostAnswer(downAfter: boolean) {
  let balance = 12500
  let down = false
  let asksAfter = 0
  const answered = (reply: Reply): Reply => {
    if (balance !== 12500) asksAfter += 1
    return down ? DOWN : reply
  }
  renderPlayerPage({
    'GET /management/players/Steve': () => answered({ status: 200, data: { data: { ...STEVE, runes: balance } } }),
    'GET /management/actions': () => (down ? DOWN : { status: 200, data: { data: [], meta: { next_cursor: null } } }),
    'POST /management/players/Steve/runes': (config) => {
      balance += 500
      down = downAfter
      throw new AxiosError('lost', AxiosError.ETIMEDOUT, config)
    },
  })
  const popup = await creditRunes()
  await waitFor(() => expect(text(popup)).toContain('Nem biztos, hogy a módosítás megtörtént.'))
  await waitFor(() => expect(asksAfter).toBeGreaterThan(0))
  await settle(50)
  return { popup, balance }
}

it('the balance from before the lost change is not given as the present one', async () => {
  const { popup, balance } = await creditWithLostAnswer(true)
  expect(balance).toBe(13000)
  expect(text(popup)).toContain(`A módosítás előtt ${runes(12500)} rúnája volt`)
})

it('when the page can ask again, the popup shows the real balance', async () => {
  const { popup, balance } = await creditWithLostAnswer(false)
  expect(balance).toBe(13000)
  expect(text(popup)).toContain(`Most ${runes(13000)} rúnája van`)
})

it('a debit over the balance from before the lost change goes on to its confirm, which names no balance', async () => {
  const { popup } = await creditWithLostAnswer(true)
  fireEvent.click(within(popup).getByRole('radio', { name: 'Levonás' }))
  fireEvent.change(within(popup).getByRole('textbox', { name: 'Összeg' }), { target: { value: '12800' } })
  fireEvent.click(within(popup).getByRole('button', { name: 'Tovább' }))
  expect((await screen.findByRole('alertdialog')).textContent).not.toContain('Egyenleg')
})
