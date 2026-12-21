/**
 * Regression test. The bug it guards against:
 * the player's name went into the request's path as it stood, so an address with an encoded slash, dots or question mark
 * asked another endpoint, and the page crashed on its answer ("Valami hiba történt") instead of "Nincs ilyen játékos.".
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { expect, it } from 'vitest'

import { ManagementPlayerPage } from '@/features/management/players/ManagementPlayerPage'
import { http } from '@/lib/api'
import { answer } from '@/test/fakeBackend'

/** Opens the address and gives back the path the browser would ask for the player (it resolves `..` and cuts the query). */
async function askedPath(address: string) {
  const asked: string[] = []
  http.defaults.adapter = (config) => {
    asked.push(new URL(`/api${config.url}`, 'https://center.example').pathname)
    return answer(config, { status: 404, data: { message: 'Nincs ilyen játékos.', code: 'players.not_found' } })
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[address]}>
        <Routes>
          <Route path="management/jatekosok/:name" element={<ManagementPlayerPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByText('Nincs ilyen játékos.')
  return asked[0]
}

it.each([
  ['..%2Fme', '/api/management/players/..%2Fme'],
  ['Steve%3Fpeek', '/api/management/players/Steve%3Fpeek'],
])('the address %s asks for a player of that name, no other endpoint', async (name, path) => {
  expect(await askedPath(`/management/jatekosok/${name}`)).toBe(path)
})

it('a plain name is asked as it stands', async () => {
  expect(await askedPath('/management/jatekosok/Steve_1')).toBe('/api/management/players/Steve_1')
})
