/**
 * Regression test (review 2026-12-18, second round, A16-1, path 3). The bug it guards against:
 * "pa" is answered (PaBlo, Patrik), the search for "pat" is refused. A return to the tab asks again by
 * itself: until that answer the error card, its focused button with it, gives way to the earlier answer's list, so the keyboard focus falls back to the page.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { PlayersPage } from '@/features/players/PlayersPage'
import { ApiError } from '@/lib/api'
import { stubBrowserApis } from '@/test/fakeBackend'

const getMock = vi.hoisted(() => vi.fn())

vi.mock('@/lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/api')>()
  return { ...original, http: { get: getMock } }
})

const answer = { data: { data: [{ name: 'PaBlo' }, { name: 'Patrik' }], meta: { more: 0 } } }
const refused = new ApiError(429, 'Túl sok próbálkozás. Próbáld újra 1 perc múlva.', {}, { code: 'too_many_requests' })

beforeEach(() => {
  stubBrowserApis()
  vi.useFakeTimers({ shouldAdvanceTime: true })
  getMock.mockReset()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

async function type(text: string) {
  fireEvent.change(screen.getByRole('searchbox', { name: 'Játékosnév' }), { target: { value: text } })
  await act(() => vi.advanceTimersByTimeAsync(300))
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/jatekosok']}>
        <Routes>
          <Route path="jatekosok" element={<PlayersPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

/** The search for `text` is refused; the visitor comes back to the tab and the new answer has not come yet. */
async function refusedThenRetried(text: string) {
  getMock.mockRejectedValueOnce(refused)
  await type(text)
  const retry = await screen.findByRole('button', { name: 'Újrapróbálás' })
  retry.focus()
  getMock.mockImplementationOnce(() => new Promise(() => {}))
  // The visitor comes back to the tab: TanStack asks the failed search again by itself.
  await act(async () => {
    window.dispatchEvent(new Event('visibilitychange'))
  })
  await act(() => vi.advanceTimersByTimeAsync(50))
  return retry
}

/** What the visitor has left of the pressed button while the new answer is on its way. */
const after = (retry: HTMLElement) => ({
  onPage: retry.isConnected,
  focused: document.activeElement === retry,
  alert: screen.queryByRole('alert')?.textContent,
})

it('after an answered search, the error card stays while a return to the tab asks again', async () => {
  renderPage()
  getMock.mockResolvedValueOnce(answer)
  await type('pa')
  await screen.findByRole('list', { name: 'Találatok' })

  const retry = await refusedThenRetried('pat')

  expect(getMock).toHaveBeenCalledTimes(3) // it did ask again
  expect(after(retry)).toEqual({ onPage: true, focused: true, alert: refused.message })
})

it('without an earlier answer the button stays and keeps the focus', async () => {
  renderPage()

  const retry = await refusedThenRetried('pat')

  expect(getMock).toHaveBeenCalledTimes(2)
  expect(after(retry)).toEqual({ onPage: true, focused: true, alert: refused.message })
})
