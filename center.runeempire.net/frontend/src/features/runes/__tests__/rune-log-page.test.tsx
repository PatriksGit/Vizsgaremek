/**
 * The player's Napló (/runak/naplo, GET /api/me/rune-log): what each kind of movement says, its signed amount, the
 * balance around it, a bought rank's state, and the older ones page by page.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it } from 'vitest'

import type { RuneMovement } from '@/features/runes/api'
import { RuneLogPage } from '@/features/runes/RuneLogPage'
import { installFakeBackend, type Reply, stubBrowserApis } from '@/test/fakeBackend'

const account = { uuid: '00000000-0000-0000-0000-000000000009', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }

const movement = (id: string, values: Partial<RuneMovement> = {}): RuneMovement => ({
  id, kind: 'credit', amount: 200, balance_before: 800, balance_after: 1000, by: null, rank: null, at: '2026-12-10T19:36:22Z', ...values,
})
const page = (data: RuneMovement[], next: string | null = null, date?: string): Reply => ({
  status: 200, data: { data, meta: { next_cursor: next } }, ...(date && { headers: { date } }),
})

let log: (cursor: string | undefined) => Reply

beforeEach(() => {
  stubBrowserApis()
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /me/stats': () => ({
      status: 200,
      data: { data: { runes: 1000, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } },
    }),
    'GET /me/rune-log': (config) => log((config.params as { cursor?: string }).cursor),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}>
      <MemoryRouter>
        <RuneLogPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
})

afterEach(cleanup)

const rows = async () => within(await screen.findByRole('region', { name: 'Rúnamozgások' })).getAllByRole('listitem')
const text = (element: HTMLElement) => element.textContent?.replace(/\s/g, ' ')

it('says each movement in words, with its sign and the balance around it', async () => {
  const rank = { group: 'dragon', name: 'Dragon', days: 30 }
  log = () =>
    page([
      movement('1', { by: 'Boss' }),
      movement('2', { kind: 'debit', amount: -200, balance_before: 1200 }),
      movement('3', { kind: 'purchase', amount: -12_000, balance_before: 13_000 }),
      movement('4', { kind: 'rank', amount: -200, balance_before: 1200, rank: { ...rank, status: 'pending' } }),
      movement('5', { kind: 'rank', amount: -200, balance_before: 1200, rank: { ...rank, status: 'delivered' } }),
      movement('6', { kind: 'rank', amount: -200, balance_before: 1200, rank: { ...rank, status: 'failed' } }),
      movement('7', { kind: 'rank', amount: -200, balance_before: 1200 }),
      movement('8', { kind: 'sent', amount: -200, balance_before: 1200, by: 'Steve' }),
      movement('9', { kind: 'received', by: 'Alex' }),
      movement('10', { kind: 'set', amount: null, balance_before: null }),
      movement('11', { kind: 'valami' as RuneMovement['kind'], amount: null, balance_before: null }),
      movement('12', { kind: 'rank', amount: -200, balance_before: 1200, rank: { ...rank, days: null, status: 'delivered' } }),
    ])

  const [credit, debit, shop, pending, delivered, failed, unnamed, sent, received, set, other, forGood] = (await rows()).map(text)
  // 19:36 UTC is 20:36 in Budapest.
  expect(credit).toBe('Jóváírás20:36 · Staff: Boss+200 rúnaEgyenleg: 800 → 1000')
  expect(debit).toContain('Levonás')
  expect(debit).toContain('−200 rúnaEgyenleg: 1200 → 1000')
  expect(shop).toContain('Játékbeli vásárlás')
  expect(shop).toContain('−12 000 rúna')
  expect(pending).toContain('Dragon rang · 30 napHamarosan megkapod')
  expect(delivered).toContain('Dragon rang · 30 napMegkaptad')
  expect(failed).toContain('Dragon rang · 30 napSikertelen')
  expect(failed).toContain('A rangot nem kaptad meg. Írj nekünk Discordon (új lapon nyílik).')
  expect(screen.getByRole('link', { name: 'Discordon (új lapon nyílik)' }).getAttribute('href')).toMatch(/^https:\/\/discord\.com\//)
  expect(unnamed).toContain('Rangvásárlás')
  expect(sent).toContain('Rúnát küldtél20:36 · Neki: Steve')
  expect(received).toContain('Rúnát kaptál20:36 · Tőle: Alex')
  expect(set).toBe('Egyenleg beállítva20:361000 rúna')
  expect(other).toContain('Rúnamozgás')
  expect(forGood).toContain('Dragon rang · örökreMegkaptad')
})

it("stands under its Budapest day, Ma and Tegnap by the server's clock, and an older page goes on with the last day", async () => {
  log = (cursor) =>
    cursor === undefined
      ? // 23:30 UTC is already the 18th in Budapest.
        page([movement('1', { at: '2026-12-17T23:30:00Z' }), movement('2', { at: '2026-12-17T22:30:00Z' })], 'next', 'Fri, 18 Dec 2026 10:00:00 GMT')
      : page([movement('3', { at: '2026-12-17T08:00:00Z' }), movement('4', { at: '2025-03-02T08:00:00Z' })])
  await rows()
  expect(screen.getAllByRole('heading', { level: 2 }).map((day) => day.textContent)).toEqual(['Ma', 'Tegnap'])

  fireEvent.click(screen.getByRole('button', { name: 'Régebbiek betöltése' }))
  await waitFor(async () => expect(await rows()).toHaveLength(4))
  expect(screen.getAllByRole('heading', { level: 2 }).map((day) => day.textContent)).toEqual(['Ma', 'Tegnap', '2025. március 2.'])
  expect(within(screen.getByRole('list', { name: 'Tegnap' })).getAllByRole('listitem')).toHaveLength(2)
})

it('loads the older ones under the newer ones, and says when that fails', async () => {
  let down = true
  log = (cursor) => {
    if (cursor === undefined) return page([movement('1')], 'next')
    return down ? { status: 429, data: { code: 'too_many_requests', message: 'Túl sok kérés.' } } : page([movement('2', { kind: 'received' })])
  }
  expect(await rows()).toHaveLength(1)
  const more = screen.getByRole('button', { name: 'Régebbiek betöltése' })

  fireEvent.click(more)
  expect((await screen.findByRole('alert')).textContent).toBe('Túl sok kérés.')
  expect(await rows()).toHaveLength(1)

  down = false
  fireEvent.click(more)
  await waitFor(async () => expect((await rows()).map((row) => text(row)?.slice(0, 12))).toEqual(['Jóváírás20:3', 'Rúnát kaptál']))
  expect(screen.queryByRole('button', { name: 'Régebbiek betöltése' })).toBeNull()
})

it('an empty log says so', async () => {
  log = () => page([])

  expect(await screen.findByText('Még nincs rúnamozgásod')).toBeTruthy()
})

it('a failed load says so and can be tried again', async () => {
  log = () => ({ status: 503, data: { code: 'runes.unavailable', message: 'x' } })
  expect(await screen.findByText('A naplót most nem sikerült betölteni.')).toBeTruthy()

  log = () => page([movement('1')])
  fireEvent.click(screen.getByRole('button', { name: 'Újrapróbálás' }))
  expect(await rows()).toHaveLength(1)
})
