/**
 * Regression test. The bug it guards against:
 * a rank request that left before a write must not put the old rank back over the write's answer (the removed GIF
 * would stand in its tile again under "GIF eltávolítva.").
 */
import { focusManager } from '@tanstack/react-query'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { installFakeBackend, type Reply } from '@/test/fakeBackend'
import { RANK as STORED, renderRankPages } from '@/test/managementRankPages'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

afterEach(() => {
  cleanup()
  focusManager.setFocused(undefined)
  vi.unstubAllGlobals()
})

const RANK: typeof STORED = { ...STORED, gif_url: '/ranks/archmage.gif' }
const ok = (rank: typeof RANK): Reply => ({ status: 200, data: { data: rank } })

/** The manager comes back to the tab (the rank is asked again), then removes the GIF; `late`: the old answer lands last. */
async function removeGifAfterReturning(late: boolean) {
  let stored = RANK
  let gets = 0
  let release: () => void = () => {}
  vi.stubGlobal('fetch', async () => {
    throw new TypeError('no backup needed here')
  })
  installFakeBackend({
    'GET /management/ranks/archmage': () => {
      gets += 1
      // Read by the server now, answered when released.
      const read = ok(stored)
      return gets === 2 ? new Promise<Reply>((resolve) => (release = () => resolve(read))) : read
    },
    'DELETE /management/ranks/archmage/gif': () => {
      stored = { ...RANK, gif_url: null }
      return ok(stored)
    },
  })
  renderRankPages()
  await screen.findByLabelText('Név')

  act(() => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
  })
  await waitFor(() => expect(gets).toBe(2))
  if (!late) await act(async () => release())
  fireEvent.click(screen.getByRole('button', { name: 'Eltávolítás: GIF' }))
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('GIF eltávolítva.'))
  if (late) await act(async () => release())
  await settle(20)

  return screen.queryByRole('img', { name: 'Archmage GIF' }) ? 'the removed GIF' : 'empty tile'
}

it('a rank asked before the removal does not bring the removed GIF back', async () => {
  const shown: string[] = []
  for (let round = 0; round < 10; round += 1) {
    shown.push(await removeGifAfterReturning(true))
    cleanup()
    vi.clearAllMocks()
  }
  expect(shown).toEqual(Array(10).fill('empty tile'))
})

it('the same rank request answered before the removal', async () => {
  expect(await removeGifAfterReturning(false)).toBe('empty tile')
})
