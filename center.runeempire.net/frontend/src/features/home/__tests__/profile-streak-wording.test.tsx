/**
 * Regression test: another player's profile speaks about the player (wording.ts,
 * "the ONLY source of these texts"), but the streak boxes' screen-reader text is StreakPanel's
 * fixed LOOK.text, written to the reader: on PatrikT's profile a screen reader hears
 * "Vasárnap (…): még nem léptél be" / "beléptél" about someone else.
 */
import { screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

import { quietStats, renderAt, serve } from '@/test/overview'

vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

const stats = quietStats({ streak: { current: 1, best: 2, week: ['done', 'missed', 'done', 'missed', 'missed', 'missed', 'pending'] } })

beforeEach(() => serve({ '/me/stats': stats, '/players/PatrikT/stats': { ...stats, name: 'PatrikT', registered_at: null } }))

/** What a screen reader hears for the seven streak boxes. */
async function streakRead() {
  const list = await screen.findByRole('list', { name: 'Napi sorozat ezen a héten' })
  await within(list).findAllByText(/: /)
  return [...list.querySelectorAll('.sr-only')].map((element) => element.textContent?.replace(/^.*: /, ''))
}

it('repro: a profile\'s streak boxes speak about the player', async () => {
  renderAt('/jatekosok/PatrikT')
  // About PatrikT, not to the reader: no "beléptél", "még nem léptél be".
  expect((await streakRead()).filter((text) => text?.includes('léptél'))).toEqual([])
})

it('control: the own overview speaks to the player', async () => {
  renderAt('/')
  // The own overview speaks to the player: that is right there.
  expect(await streakRead()).toEqual(['beléptél', 'kimaradt', 'beléptél', 'kimaradt', 'kimaradt', 'kimaradt', 'még nem léptél be'])
})
