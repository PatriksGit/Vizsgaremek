/**
 * A page reached quietly (router state {quiet: true}) stays quiet, and the NEXT page, reached without
 * that state, is not quiet. quiet-page-stays-quiet.test.tsx covers only the first half; this pins the second, which the
 * simplified AppLayout (data-quiet read from `arrival` alone) must keep.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, expect, it } from 'vitest'

import { AppLayout } from '@/features/app/AppLayout'
import { getMock } from '@/test/getMock'

beforeEach(() => {
  getMock.mockImplementation(async (url: string) => {
    if (url === '/auth/me') {
      return { data: { data: { uuid: 'u', username: 'reprouser', display_name: 'ReproUser', registered_at: null } } }
    }
    throw new Error(`unexpected GET ${url}`)
  })
})

function renderHome(state: unknown) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[{ pathname: '/', state }]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<h1 className="content-in">Főoldal tartalma</h1>} />
            <Route path="rangok" element={<h1 className="content-in">Rangok tartalma</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

it('a quiet home: the next page (Rangok, no state) is not quiet', () => {
  renderHome({ quiet: true })
  expect(screen.getByRole('heading', { name: 'Főoldal tartalma' }).closest('[data-quiet]')).not.toBeNull()

  fireEvent.click(screen.getAllByRole('link', { name: /Rangok/ })[0])

  expect(screen.getByRole('heading', { name: 'Rangok tartalma' }).closest('[data-quiet]')).toBeNull()
})

it('a page opened again builds up quickly (data-again), a page seen first does not', () => {
  renderHome(null)
  const again = (name: string) => screen.getByRole('heading', { name }).closest('[data-again]') !== null
  expect(again('Főoldal tartalma')).toBe(false)

  fireEvent.click(screen.getAllByRole('link', { name: /Rangok/ })[0])
  expect(again('Rangok tartalma')).toBe(false)

  fireEvent.click(screen.getAllByRole('link', { name: /Főoldal/ })[0])
  expect(again('Főoldal tartalma')).toBe(true)
})
