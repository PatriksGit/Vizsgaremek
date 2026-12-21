/**
 * A network that blocks Discord (a school's, an ad blocker's) gives no member picture. The stand-in for a missing one came
 * from the same Discord address, so every member showed the browser's broken-image mark.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { DiscordCard } from '@/features/home/DiscordCard'
import { installFakeBackend } from '@/test/fakeBackend'

const PICTURE = 'https://cdn.discordapp.com/widget-avatars/anna.png'

beforeEach(() => {
  installFakeBackend({
    'GET /discord-widget': () => ({
      status: 200,
      data: { data: { presence_count: 1, instant_invite: null, members: [{ username: 'Anna', avatar_url: PICTURE, status: 'online' }] } },
    }),
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** The browser's loader Base UI asks before it shows a picture: it answers `event` for every address. */
function stubImages(event: 'onload' | 'onerror') {
  vi.stubGlobal('Image', class {
    onload = () => {}
    onerror = () => {}
    set src(_: string) {
      queueMicrotask(() => this[event]())
    }
  })
}

async function openCard() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DiscordCard />
    </QueryClientProvider>,
  )
  return within(await screen.findByRole('list', { name: 'Online tagok' }))
}

it('no picture from Discord leaves no broken image beside the member', async () => {
  stubImages('onerror')
  const list = await openCard()

  expect(list.getByText('Anna')).toBeTruthy()
  // What the browser does with an address it cannot reach.
  list.queryAllByAltText('').forEach((image) => fireEvent.error(image))
  expect(list.queryAllByAltText('').map((image) => image.getAttribute('src'))).toEqual([])
})

it('a picture that loads is shown', async () => {
  stubImages('onload')
  const list = await openCard()

  expect((await list.findByAltText('')).getAttribute('src')).toBe(PICTURE)
})
