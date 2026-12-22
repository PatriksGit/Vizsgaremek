/**
 * Regression test. The bugs it guards against:
 * "pa" is answered (PaBlo, Patrik), the search typed on from it is refused, and it is asked again. Until that answer the
 * card with the focused "Újrapróbálás" gave way to the earlier answer's list (or to skeletons when that holds no such
 * name), so the keyboard focus fell back to the page.
 */
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { getMock } from '@/test/getMock'
import { renderAt } from '@/test/overview'
import { backToTheTab, paAnswer, tooManyRequests, typeName } from '@/test/playerSearch'

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  getMock.mockReset()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

/** The visitor presses the button. */
async function press() {
  fireEvent.click(screen.getByRole('button', { name: 'Újrapróbálás' }))
  await act(() => vi.advanceTimersByTimeAsync(50))
}

it.each([
  ['"Újrapróbálás" pressed after an earlier answer', 'pa', 'pat', press],
  ['"Újrapróbálás" pressed after an earlier answer without such a name', 'pa', 'pax', press],
  ['"Újrapróbálás" pressed without an earlier answer', null, 'pat', press],
  ['a return to the tab after an earlier answer', 'pa', 'pat', backToTheTab],
  ['a return to the tab without an earlier answer', null, 'pat', backToTheTab],
] as const)('%s: the error card and the focus stay while it asks', async (_name, earlier, refused, askAgain) => {
  renderAt('/jatekosok')
  if (earlier) {
    getMock.mockResolvedValueOnce(paAnswer)
    await typeName(earlier)
    await screen.findByRole('list', { name: 'Találatok' })
  }
  getMock.mockRejectedValueOnce(tooManyRequests)
  await typeName(refused)
  const retry = await screen.findByRole('button', { name: 'Újrapróbálás' })
  retry.focus()

  // The new answer has not come yet.
  getMock.mockImplementationOnce(() => new Promise(() => {}))
  await askAgain()

  expect(getMock).toHaveBeenCalledTimes(earlier ? 3 : 2) // it did ask again
  expect({ onPage: retry.isConnected, focused: document.activeElement === retry, alert: screen.queryByRole('alert')?.textContent }).toEqual({
    onPage: true,
    focused: true,
    alert: tooManyRequests.message,
  })
})
