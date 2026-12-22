import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router'

import { ManagementNewRankPage } from '@/features/management/ranks/ManagementNewRankPage'
import { ManagementRankPage } from '@/features/management/ranks/ManagementRankPage'

/**
 * A stored rank as the backend answers it on /management/ranks/archmage: 30 days for 500 runes, no image, no season,
 * no colour. A test spreads over it what it is about.
 */
export const RANK = {
  group: 'archmage',
  name: 'Archmage',
  details: 'Repülés',
  gif_url: null as string | null,
  prefix_url: null as string | null,
  prices: [{ days: 30, runes: 500 }] as { days: number | null; runes: number }[],
  season_ends_at: null,
  color: null,
  weight: 20,
  season_ends_on: null as string | null,
  own_color: null as string | null,
  luckperms_color: null,
  holders: 3,
}

/**
 * The rank editor (Archmage's, unless `at` names another address or history) and the create page, with a fresh cache and
 * a stub of the list they lead back to. `beside` stands outside the pages: a link to leave by, a Back button.
 */
export function renderRankPages({ at = ['/management/gazdasag/rangok/archmage'], beside }: { at?: string[]; beside?: ReactNode } = {}) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={at}>
        {beside}
        <Routes>
          <Route path="management/gazdasag/rangok/:group" element={<ManagementRankPage />} />
          <Route path="management/gazdasag/uj-rang" element={<ManagementNewRankPage />} />
          <Route path="management/gazdasag" element={<h1>Rangok listája</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
