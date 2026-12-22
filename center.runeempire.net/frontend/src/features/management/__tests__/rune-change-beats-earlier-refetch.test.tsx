/**
 * Regression test. The bug it guards against:
 * a player GET that left before the rune change (the refetch on the window's focus) answers after it, and the
 * old balance replaces the new one on the tile, under the "Rúnák módosítva." toast.
 */
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'

import { askRuneChange, confirmButton, held, ok, playerLoaded, renderPlayerPage, STEVE } from '@/test/managementPlayer'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

/** The Rúna tile's number. */
const runes = () =>
  screen.getAllByText('Rúna').find((node) => node.tagName === 'SPAN' && node.parentElement?.tagName === 'DIV')?.parentElement?.textContent?.replace(/\D/g, '')

/** One change; `late`: the focus refetch's answer, read before the change, comes after the change's own answer. */
async function change(late: boolean) {
  const old = held()
  let asks = 0
  const { client } = renderPlayerPage({
    'GET /management/players/Steve': () => (++asks === 2 ? old.reply : ok(asks === 1 ? STEVE : { ...STEVE, runes: 13000 })),
    'POST /management/players/Steve/runes': () => ok({ ...STEVE, runes: 13000 }),
  })
  await playerLoaded()
  await askRuneChange()
  const confirm = await confirmButton('Jóváírás')
  // The manager comes back to the tab (the reason was copied from elsewhere): the page asks the player again.
  act(() => void window.dispatchEvent(new Event('visibilitychange')))
  await waitFor(() => expect(asks).toBe(2))
  if (!late) old.release(ok(STEVE))
  if (!late) await settle(50)
  fireEvent.click(confirm)
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rúnák módosítva.'))
  if (late) old.release(ok(STEVE))
  await settle(50)
  const shown = runes()
  cleanup()
  client.clear()
  toastMock.success.mockClear()
  return shown
}

it('a player asked before the change does not bring the old balance back', async () => {
  expect(await change(true)).toBe('13000')
})

it('the same player answered before the change', async () => {
  expect(await change(false)).toBe('13000')
})
