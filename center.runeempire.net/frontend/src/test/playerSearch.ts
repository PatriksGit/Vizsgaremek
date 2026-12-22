import { act, fireEvent, screen, within } from '@testing-library/react'
import { vi } from 'vitest'

import { ApiError } from '@/lib/api'

/* The Játékosok search on fake timers (shouldAdvanceTime), its answers given with getMock. */

/** What "pa" finds. */
export const paAnswer = { data: { data: [{ name: 'PaBlo' }, { name: 'Patrik' }], meta: { more: 0 } } }

export const tooManyRequests = new ApiError(429, 'Túl sok próbálkozás. Próbáld újra 1 perc múlva.', {}, { code: 'too_many_requests' })

/** Types into the box and waits `ms`: the search is asked 250 ms after the last letter. */
export async function typeName(text: string, ms = 300) {
  fireEvent.change(screen.getByRole('searchbox', { name: 'Játékosnév' }), { target: { value: text } })
  await act(() => vi.advanceTimersByTimeAsync(ms))
}

/** The visitor comes back to the tab: TanStack asks what is stale or failed again. */
export async function backToTheTab() {
  await act(async () => {
    window.dispatchEvent(new Event('visibilitychange'))
  })
  await act(() => vi.advanceTimersByTimeAsync(50))
}

/** The names listed; null without a list. */
export function listed() {
  const list = screen.queryByRole('list', { name: 'Találatok' })
  return list && within(list).getAllByRole('link').map((link) => link.textContent)
}
