/** Another account logs in without a page load: the overview must not show the earlier player's numbers as theirs. */
import { QueryClient } from '@tanstack/react-query'
import { act, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { accountQueryKey } from '@/features/auth/queries'
import { quietStats, renderAt, serve } from '@/test/overview'

vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

it("the earlier player's numbers are gone at once, before the new player's arrive", async () => {
  const client = new QueryClient()
  serve({ '/me/stats': quietStats({ runes: 1234 }) })
  renderAt('/', client)
  await screen.findByText('1234')

  serve({ '/me/stats': () => new Promise(() => {}) })
  await act(async () => client.setQueryData(accountQueryKey, { uuid: 'u-other', username: 'other', display_name: 'Other', registered_at: null }))

  expect(await screen.findByRole('heading', { level: 1, name: 'Other' })).toBeTruthy()
  expect(screen.queryByText('1234')).toBeNull()
})
