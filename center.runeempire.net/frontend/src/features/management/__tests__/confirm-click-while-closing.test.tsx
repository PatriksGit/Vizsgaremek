/**
 * Regression test. The bug it guards against:
 * the answer came quickly, and while the confirm was still closing its button could be pressed again: a slow double
 * click credited the runes twice.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterAll, beforeAll, expect, it } from 'vitest'

import { askRuneChange, ok, renderPlayerPage, STEVE } from '@/test/managementPlayer'
import { settle } from '@/test/settle'

// jsdom plays no animations; one that never ends keeps the closing popup on screen, as a browser does for a moment.
beforeAll(() => {
  Element.prototype.getAnimations = () => [{ finished: new Promise(() => {}) } as unknown as Animation]
})
afterAll(() => {
  Reflect.deleteProperty(Element.prototype, 'getAnimations')
})

/** Opens the confirm of a 500-rune credit on the player's page; gives back the confirm and the stored balance. */
async function askCredit() {
  let runes = 1000
  renderPlayerPage({
    'GET /management/players/Steve': () => ok({ ...STEVE, runes }),
    'POST /management/players/Steve/runes': () => {
      runes += 500
      return ok({ ...STEVE, runes })
    },
  })
  await askRuneChange()
  return { confirm: await screen.findByRole('alertdialog'), balance: () => runes }
}

const press = (confirm: HTMLElement) => fireEvent.click(within(confirm).getByText('Jóváírás'))

it('a second press on the closing confirm does not credit again', async () => {
  const { confirm, balance } = await askCredit()
  press(confirm)
  await waitFor(() => expect(confirm.hasAttribute('data-closed')).toBe(true))
  press(confirm)
  await settle(50)
  expect(balance()).toBe(1500)
})

it('one press credits once', async () => {
  const { confirm, balance } = await askCredit()
  press(confirm)
  await waitFor(() => expect(confirm.hasAttribute('data-closed')).toBe(true))
  await settle(50)
  expect(balance()).toBe(1500)
})
