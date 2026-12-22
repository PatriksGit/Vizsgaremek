/**
 * Another player's profile, /jatekosok/<name> (owner, 2026-11-17): the
 * overview's dashboard with that player's numbers and friends, its labels
 * about the player; an unknown name says so. Each `it` is one case.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'

import { PlayerProfilePage } from '@/features/players/PlayerProfilePage'
import { ApiError } from '@/lib/api'
import { getMock } from '@/test/getMock'
import { quietStats, renderAt, serve, timesAsked } from '@/test/overview'

vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

const profile = { ...quietStats({ runes: 1250 }), name: 'PatrikT', registered_at: '2026-10-01T09:30:00+00:00' }

/** PatrikT's profile, opened. */
function openProfile(stats: unknown, friends: unknown[] = []) {
  serve({ '/players/PatrikT/stats': stats, '/players/PatrikT/friends': friends })
  renderAt('/jatekosok/PatrikT')
}

beforeEach(() => {
  getMock.mockReset()
})

it('shows the player’s numbers and friends with labels about the player', async () => {
  openProfile(profile, [{ name: 'Barat', online: true, has_profile: true, rank: { name: 'Játékos', color: null } }])

  // hu-HU groups digits only from five on.
  expect(await screen.findByText('1250')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1, name: 'PatrikT' })).toBeTruthy()
  for (const label of ['Rúnái', 'Játékideje', 'Rangja', 'Büntetése', 'Barátai']) expect(screen.getByText(label)).toBeTruthy()
  expect(screen.queryByText('Rúnáid')).toBeNull()
  expect(await screen.findByText('Barat')).toBeTruthy()
})

it('an unknown player says so and is not asked again', async () => {
  openProfile(() => {
    throw new ApiError(404, 'Nincs ilyen játékos.', {}, { code: 'players.not_found' })
  })

  expect(await screen.findByRole('heading', { name: 'Nincs ilyen játékos' })).toBeTruthy()
  expect(timesAsked('/players/PatrikT/stats')).toBe(1)
})

it('a friend without a website account is shown but not linked', async () => {
  openProfile(profile, [
    { name: 'Barat', online: false, has_profile: true, rank: null },
    { name: 'RegiJatekos', online: false, has_profile: false, rank: null },
  ])

  expect((await screen.findByText('Barat')).closest('a')?.getAttribute('href')).toBe('/jatekosok/Barat')
  expect(screen.getByText('RegiJatekos').closest('a')).toBeNull()
})

it('a refusal for asking too often is not asked again at once and shows dashes, not "no such player"', async () => {
  openProfile(() => {
    throw new ApiError(429, 'Túl sok próbálkozás. Próbáld újra 1 perc múlva.', {}, { code: 'too_many_requests' })
  })

  expect(await screen.findByText('Rúnái')).toBeTruthy()
  await screen.findAllByText('(most nem érhető el)', { exact: false })
  expect(timesAsked('/players/PatrikT/stats')).toBe(1)
  expect(screen.queryByRole('heading', { name: 'Nincs ilyen játékos' })).toBeNull()
})

it('a name no player can have says so without asking', () => {
  serve()
  renderAt('/jatekosok/a%20b')

  expect(screen.getByRole('heading', { name: 'Nincs ilyen játékos' })).toBeTruthy()
  expect(getMock).not.toHaveBeenCalled()
})

it('a friend opens their own profile, whose back link returns to the first one', async () => {
  serve({
    '/players/PatrikT/stats': profile,
    '/players/PatrikT/friends': [{ name: 'Barat', online: false, has_profile: true, rank: null }],
    '/players/Barat/stats': { ...profile, name: 'Barat', runes: 7 },
  })
  renderAt('/jatekosok/PatrikT')

  fireEvent.click(await screen.findByRole('link', { name: /Barat/ }))

  expect(await screen.findByRole('heading', { level: 1, name: 'Barat' })).toBeTruthy()
  expect(await screen.findByText('7')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Vissza: PatrikT' }).getAttribute('href')).toBe('/jatekosok/PatrikT')
})

it('the back link returns to the search the player came from', async () => {
  serve({ '/players/PatrikT/stats': profile })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[{ pathname: '/jatekosok/PatrikT', state: { back: { to: '/jatekosok?q=pat', label: 'Vissza a kereséshez' } } }]}>
        <Routes>
          <Route path="jatekosok/:name" element={<PlayerProfilePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

  expect(screen.getByRole('link', { name: 'Vissza a kereséshez' }).getAttribute('href')).toBe('/jatekosok?q=pat')
})
