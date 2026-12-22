/**
 * Regression test. The bugs it guards against:
 * an answered search ("pa": PaBlo, Patrik) is asked again a minute later, and that refresh is refused (429). The list the
 * player was reading gave way to the error, although the last good answer was still in the cache: on a return to the tab, on
 * the way back from a profile, and while typing on from it.
 */
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getMock } from '@/test/getMock'
import { renderAt, timesAsked } from '@/test/overview'
import { backToTheTab, listed, paAnswer, tooManyRequests, typeName } from '@/test/playerSearch'

vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

let refused = false

beforeEach(async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-11-23T12:00:00Z') })
  refused = false
  getMock.mockImplementation(async (url: string) => {
    if (url !== '/players') throw new Error('no profile in this test')
    if (refused) throw tooManyRequests
    return paAnswer
  })
  renderAt('/jatekosok')
  await typeName('pa')
  await screen.findByRole('list', { name: 'Találatok' })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe.each([
  ['refused', true],
  ['good', false],
])('a %s refresh a minute later', { timeout: 15_000 }, (_name, refuse) => {
  it('on a return to the tab keeps the results, which narrow while typing on', async () => {
    refused = refuse
    await act(() => vi.advanceTimersByTimeAsync(61_000))
    await backToTheTab()

    expect(timesAsked('/players')).toBe(2) // it did refresh
    expect(listed()).toEqual(['PaBlo', 'Patrik'])

    await typeName('pat', 100) // before the 250 ms debounce asks for "pat"
    expect(screen.queryByRole('alert')).toBeNull()
    expect(listed()).toEqual(['Patrik'])
  })

  it('on the way back from a profile keeps the results', async () => {
    fireEvent.click(screen.getByRole('link', { name: 'Patrik' }))
    await screen.findByRole('link', { name: 'Vissza a kereséshez' })
    refused = refuse
    await act(() => vi.advanceTimersByTimeAsync(61_000))
    fireEvent.click(screen.getByRole('link', { name: 'Vissza a kereséshez' }))
    await act(() => vi.advanceTimersByTimeAsync(50))

    expect(timesAsked('/players')).toBe(2)
    expect(listed()).toEqual(['PaBlo', 'Patrik'])
  })
})
