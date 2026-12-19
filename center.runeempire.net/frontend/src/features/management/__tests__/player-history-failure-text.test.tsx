/** Előzmények' load error is the page's own sentence, as on every other Management card, whatever the backend answers. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, expect, it } from 'vitest'

import { PlayerHistoryCard } from '@/features/management/PlayerHistoryCard'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
})

function renderHistory(reply: Reply) {
  installFakeBackend({ 'GET /management/actions': () => reply, 'GET /ranks': () => ({ status: 200, data: { data: [] } }) })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <PlayerHistoryCard name="Teri" now={new Date('2026-12-19T12:00:00Z')} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

it('a refused load says the card\'s own sentence and offers "Újrapróbálás"', async () => {
  renderHistory({ status: 429, data: { message: 'Túl sok próbálkozás, próbáld újra később.', code: 'too_many_requests' } })
  expect((await screen.findByRole('alert')).textContent).toBe('Az előzményeket most nem sikerült betölteni.')
  expect(screen.getByRole('button', { name: 'Újrapróbálás' })).not.toBeNull()
})

it('an empty history is no error', async () => {
  renderHistory({ status: 200, data: { data: [], meta: { next_cursor: null } } })
  expect(await screen.findByText('Még nincs előzmény.')).not.toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})
