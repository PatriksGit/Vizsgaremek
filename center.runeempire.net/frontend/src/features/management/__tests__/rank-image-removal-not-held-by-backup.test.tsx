/**
 * Regression test. The bug it guards against:
 * the stored image is read back before its removal, without a time limit: on a connection that hangs the tile stayed
 * locked and the removal never left, without a word.
 */
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { installFakeBackend } from '@/test/fakeBackend'
import { RANK as STORED, renderRankPages } from '@/test/managementRankPages'
import { settle } from '@/test/settle'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const RANK: typeof STORED = { ...STORED, gif_url: '/old.gif' }

/** Presses the GIF's "Eltávolítás" while its re-read answers as `fetchImage` does; gives back the requests sent. */
async function requestsOfRemoval(fetchImage: typeof fetch) {
  vi.stubGlobal('fetch', fetchImage)
  const calls = installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: RANK } }),
    'DELETE /management/ranks/archmage/gif': () => ({ status: 200, data: { data: { ...RANK, gif_url: null } } }),
  })
  renderRankPages()
  fireEvent.click(await screen.findByRole('button', { name: 'Eltávolítás: GIF' }))
  await settle(50)
  return calls
}

it('a re-read that never answers gives up when its time is over, and the removal goes', async () => {
  // The time limit is over at once.
  vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort())
  const hanging: typeof fetch = (_url, options) =>
    new Promise((_resolve, reject) => {
      if (options?.signal?.aborted) reject(options.signal.reason)
    })
  expect(await requestsOfRemoval(hanging)).toContain('DELETE /management/ranks/archmage/gif')
})

it('a re-read that fails at once does not hold the removal either', async () => {
  expect(await requestsOfRemoval(() => Promise.reject(new TypeError('network down')))).toContain('DELETE /management/ranks/archmage/gif')
})
