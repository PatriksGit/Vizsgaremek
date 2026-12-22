/**
 * Regression test. The bug it guards against:
 * a staff rune change pressed while the connection is down is held by TanStack Query (networkMode 'online',
 * the default) with no word on the screen, and goes out by itself when the connection returns -- also after the manager
 * has left the page and asked for it again.
 */
import { act, cleanup, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { queryClient } from '@/queryClient'
import { creditRunes, ok, renderPlayerPage, STEVE } from '@/test/managementPlayer'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

/** The device's connection: what the app asks (navigator.onLine) and what TanStack listens to (the events). */
function setConnection(up: boolean) {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(up)
  act(() => void window.dispatchEvent(new Event(up ? 'online' : 'offline')))
}

afterEach(() => {
  setConnection(true)
  vi.restoreAllMocks()
  cleanup()
  queryClient.clear()
})

/** Steve's page with the app's own query client (its networkMode is what this guards); `credits`: those that arrived. */
function openPage() {
  const credits: unknown[] = []
  const { router } = renderPlayerPage(
    {
      'POST /management/players/Steve/runes': (config) => {
        credits.push(JSON.parse(config.data as string))
        return ok({ ...STEVE, runes: 13000 })
      },
    },
    { client: queryClient },
  )
  return { credits, go: (delta: number) => act(() => router.navigate(delta)) }
}

it('a credit pressed offline, also twice, is not sent by itself once the connection returns', async () => {
  const { credits, go } = openPage()
  await screen.findByRole('button', { name: 'Rúna módosítása' })
  setConnection(false)
  await creditRunes()
  await settle(50)

  // The manager gives up, goes back, returns and asks for it again.
  await go(-1)
  await go(1)
  await creditRunes()
  await settle(50)
  setConnection(true)
  await settle(50)
  expect(credits).toEqual([])
})

it('it says at once that nothing was sent', async () => {
  openPage()
  await screen.findByRole('button', { name: 'Rúna módosítása' })
  setConnection(false)
  await creditRunes()
  await waitFor(() => expect(toastMock.error).toHaveBeenCalled())
  expect(toastMock.error.mock.calls[0][0]).toContain('Nincs internetkapcsolat, így semmi nem ment el.')
})

it('a credit pressed online is sent once, at the press', async () => {
  const { credits, go } = openPage()
  await creditRunes()
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rúnák módosítva.'))
  await go(-1)
  await settle(50)
  expect(credits).toEqual([{ change: 'credit', amount: 500, reason: 'Event' }])
})
