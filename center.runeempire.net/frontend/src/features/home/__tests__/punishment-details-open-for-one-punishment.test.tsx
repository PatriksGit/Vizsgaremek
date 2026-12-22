/**
 * Regression test. The bug it guards against:
 * the punishment details a player tapped open opened again by themselves after the 60 s refreshes: for a new punishment, or
 * for the same one once LiteBans, unreadable for a moment, was back.
 */
import { QueryClient } from '@tanstack/react-query'
import { act, fireEvent, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import type { MyStats } from '@/features/home/api'
import { quietStats, renderAt, serve } from '@/test/overview'
import { settle } from '@/test/settle'

vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

const mute = quietStats({
  punishment: { kind: 'mute', until: '2026-11-25T10:00:00Z', issued_at: '2026-11-20T10:00:00Z', issued_by: 'Mod', reason: 'Első némítás' },
})
const secondMute = quietStats({
  punishment: { kind: 'mute', until: '2026-12-05T10:00:00Z', issued_at: '2026-11-24T10:00:00Z', issued_by: 'Mod', reason: 'Második némítás' },
})
const none = quietStats()
const unreadable = quietStats({ unavailable: ['punishment'] })

const trigger = () => screen.findByRole('button', { name: /Némítva eddig/ })

/** Opens the overview with the first mute, taps its details open if asked, then lets a refresh bring each of `later`. */
async function reasonsShownAfter(tapFirst: boolean, later: MyStats[]) {
  const client = new QueryClient()
  serve({ '/me/stats': mute })
  renderAt('/', client)
  const button = await trigger()
  if (tapFirst) {
    fireEvent(button, Object.assign(new Event('pointerdown', { bubbles: true }), { pointerType: 'touch' }))
    fireEvent.click(button)
    expect(await screen.findByText('Első némítás')).toBeTruthy()
  }

  for (const stats of later) {
    serve({ '/me/stats': stats })
    await act(() => client.refetchQueries({ queryKey: ['stats'] }))
    // The details close (and would open) with a short animation.
    await settle(300)
  }
  await trigger()
  return screen.queryAllByText(/ némítás$/).map((reason) => reason.textContent)
}

it.each([
  ['a new punishment in place of the old one', [secondMute]],
  ['a new punishment after "Nincsen"', [none, secondMute]],
  ['the same punishment after LiteBans could not be read', [unreadable, mute]],
])('%s stays closed after an earlier tap', { timeout: 15_000 }, async (_name, later) => {
  expect(await reasonsShownAfter(true, later)).toEqual([])
})

it('control: a refresh with the same punishment leaves the tapped details open', { timeout: 15_000 }, async () => {
  expect(await reasonsShownAfter(true, [mute])).toEqual(['Első némítás'])
})
