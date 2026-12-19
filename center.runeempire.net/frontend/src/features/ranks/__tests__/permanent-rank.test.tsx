/**
 * A permanent rank in the shop (owner, 2026-12-19): "Örökre" where the durations are, one price, and bought for good
 * (days null). Who has it already, or has bought it and waits for it, cannot buy it again: the button is off.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import type { MyRank } from '@/features/ranks/api'
import { RanksPage } from '@/features/ranks/RanksPage'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const account = { uuid: '00000000-0000-0000-0000-000000000011', username: 'shopper', display_name: 'Shopper', registered_at: '2026-01-01T10:00:00Z' }
const held: MyRank = { group: 'dragon', expires_at: null, permanent: false, pending: false, pending_permanent: false }

let mine: MyRank[]
let prices: { days: number | null; runes: number }[]
let seasonEndsAt: string | null
let sent: { days: number | null; price: number }[]

beforeEach(() => {
  stubBrowserApis()
  document.cookie = 'XSRF-TOKEN=x'
  mine = []
  prices = [{ days: null, runes: 5000 }]
  seasonEndsAt = null
  sent = []
  installFakeBackend({
    'GET /auth/me': () => ({ status: 200, data: { data: account } }),
    'GET /ranks': () => ({
      status: 200,
      data: {
        data: [{ group: 'dragon', name: 'Dragon', details: 'Szöveg.', gif_url: null, prefix_url: null, season_ends_at: seasonEndsAt, color: null, prices }],
      },
    }),
    'GET /me/stats': () => ({
      status: 200,
      data: { data: { runes: 6000, playtime: null, streak: null, rank: null, punishment: null, unavailable: [] } },
    }),
    'GET /me/ranks': () => ({ status: 200, data: { data: mine } }),
    'POST /ranks/dragon/purchase': (config) => {
      sent.push(JSON.parse(config.data as string))
      mine = [{ ...held, pending: true, pending_permanent: true }]
      return { status: 201, data: { data: { group: 'dragon', name: 'Dragon', days: null } } }
    },
  })
})

afterEach(cleanup)

async function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <RanksPage />
        <Toaster />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  // The card's facts are in once the balance is.
  await screen.findByText(/^6000 rúna$/, { selector: 'section span' })
  return screen.findByRole('article')
}

const buyButton = (name: string) => screen.findByRole('button', { name }) as Promise<HTMLButtonElement>

it('says Örökre in place of the durations', async () => {
  const card = await renderPage()

  expect(within(card).getByText('Örökre')).toBeTruthy()
  expect(within(card).getByText(/^5000 rúna$/)).toBeTruthy()
  expect(within(card).queryByRole('radio')).toBeNull()
})

it('is bought for good, and then cannot be bought again', async () => {
  await renderPage()
  fireEvent.click(await buyButton('Megveszem: Dragon, örökre'))
  const popup = await screen.findByRole('alertdialog')
  expect(popup.textContent).toContain('Dragon · örökre')
  expect(popup.textContent).toContain('Nem jár le, örökre a tiéd lesz.')
  expect(popup.textContent).not.toMatch(/Lejárat|\bnap\b/)

  fireEvent.click(within(popup).getByRole('button', { name: 'Igen' }))

  expect(await screen.findByText(/^Megvetted: Dragon, örökre\. Hamarosan megkapod a szerveren\.$/)).toBeTruthy()
  expect(sent).toEqual([expect.objectContaining({ days: null, price: 5000 })])
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect((await buyButton('Már megvetted: Dragon')).disabled).toBe(true)
})

it('who has it for good sees the button switched off', async () => {
  mine = [{ ...held, permanent: true }]
  const card = await renderPage()

  expect((await buyButton('Örökre a tiéd: Dragon')).disabled).toBe(true)
  expect(within(card).getByText(/^5000 rúna$/)).toBeTruthy()
})

it('who has it for some days may still buy it for good, and is told that it replaces those', async () => {
  mine = [{ ...held, expires_at: new Date(Date.now() + 10 * 86_400_000).toISOString() }]
  await renderPage()
  await screen.findByText(/^Aktív eddig:/)

  fireEvent.click(await buyButton('Megveszem: Dragon, örökre'))

  const popup = await screen.findByRole('alertdialog')
  expect(popup.textContent).toContain('Biztosan szeretnéd megvásárolni a rangot?')
  expect(popup.textContent).toContain('A mostani, lejáró rangod helyett örökre a tiéd lesz.')
})

it('a seasonal one is no longer sold after its season', async () => {
  seasonEndsAt = '2026-01-01T00:00:00Z'
  const card = await renderPage()

  expect(await within(card).findByText('Már nem vásárolható')).toBeTruthy()
  expect(within(card).queryByRole('button', { name: /^Megveszem/ })).toBeNull()
})

it('a rank sold for days cannot be bought by who has bought it for good before', async () => {
  prices = [{ days: 30, runes: 1000 }]
  mine = [{ ...held, pending: true, pending_permanent: true }]
  const card = await renderPage()

  expect(await within(card).findByText('Már megvetted')).toBeTruthy()
  expect(within(card).queryByRole('button', { name: /Megveszem|Meghosszabbítom/ })).toBeNull()
})
