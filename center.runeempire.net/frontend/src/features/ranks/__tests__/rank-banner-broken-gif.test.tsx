/**
 * Regression test (review 2026-12-19, A21-1). The bug it guards against:
 * a rank's GIF that does not load (the file is gone, the image limit answers 429) left the browser's broken-image mark
 * and the words "Dragon rang animációja" on the card. The strip stays empty then, like for a rank without a GIF; a
 * corrected address is tried again.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { RanksPage } from '@/features/ranks/RanksPage'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const account = { uuid: '00000000-0000-0000-0000-000000000011', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }
const GIF = 'Dragon rang animációja'

let gifUrl: string
let client: QueryClient

beforeEach(() => {
  stubBrowserApis()
  gifUrl = '/api/rank-images/gone.gif'
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /ranks': () => ({
      status: 200,
      data: {
        data: [{ group: 'dragon', name: 'Dragon', details: 'Szöveg.', gif_url: gifUrl, prefix_url: null, season_ends_at: null, color: null, prices: [{ days: 30, runes: 1000 }] }],
      },
    }),
    'GET /me/stats': () => ({ status: 200, data: { data: { runes: 6000, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } } }),
    'GET /me/ranks': () => ({ status: 200, data: { data: [] } }),
  })
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <RanksPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
})

afterEach(cleanup)

it('repro: a GIF that does not load leaves the strip empty, and a corrected one is shown', async () => {
  const card = await screen.findByRole('article')
  fireEvent.error(within(card).getByRole('img', { name: GIF }))

  expect(within(card).queryByRole('img', { name: GIF })).toBeNull()
  expect(card.querySelector('.aspect-5\\/2')).toBeTruthy()

  gifUrl = '/api/rank-images/new.gif'
  await client.invalidateQueries({ queryKey: ['ranks'] })
  await waitFor(() => expect(within(card).getByRole('img', { name: GIF }).getAttribute('src')).toBe(gifUrl))
})

it('control: a GIF that loads stays', async () => {
  const card = await screen.findByRole('article')
  fireEvent.load(within(card).getByRole('img', { name: GIF }))

  expect(within(card).getByRole('img', { name: GIF })).toBeTruthy()
})
