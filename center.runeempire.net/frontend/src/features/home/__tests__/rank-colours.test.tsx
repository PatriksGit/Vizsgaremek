/**
 * Ranks in their colour (owner, 2026-11-13): the colour set in game with
 * `/lp group <group> meta set color #RRGGBB` colours the player's own rank on
 * the "Rangod" card, and each friend's name and rank label. A rank without a
 * colour keeps the neutral text colour; a friend whose rank could not be read
 * gets no label.
 */
import { screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

import { quietStats, renderAt, serve } from '@/test/overview'

vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

/** #E5675A as the browser reads it back. */
const MANAGER_RED = 'rgb(229, 103, 90)'

beforeEach(() => {
  serve({
    '/me/stats': quietStats({ rank: { group: 'manager', name: 'Manager', expires_at: null, color: '#E5675A' } }),
    '/me/friends': [
      { name: 'Anna', online: true, has_profile: true, rank: { name: 'Manager', color: '#E5675A' } },
      { name: 'Bela', online: false, has_profile: true, rank: { name: 'Játékos', color: null } },
      { name: 'Cili', online: false, has_profile: true, rank: null },
    ],
  })
  renderAt('/')
})

it('the player\'s own rank is shown in its colour', async () => {
  const card = (await screen.findByText('Rangod')).closest('li')!

  expect((await within(card).findByText('Manager')).style.color).toBe(MANAGER_RED)
})

it('each friend\'s name and rank label take the rank\'s colour; no colour stays neutral', async () => {
  const friends = await screen.findByRole('region', { name: 'Barátaid' })
  const anna = (await within(friends).findByText('Anna')).closest('li')!
  const bela = within(friends).getByText('Bela').closest('li')!
  const cili = within(friends).getByText('Cili').closest('li')!

  expect({
    annaName: within(anna).getByText('Anna').style.color,
    annaRank: within(anna).getByText('Manager').style.color,
    belaName: within(bela).getByText('Bela').style.color,
    belaRank: within(bela).queryByText('Játékos') !== null,
    ciliRank: cili.textContent,
  }).toEqual({
    annaName: MANAGER_RED,
    annaRank: MANAGER_RED,
    belaName: '',
    belaRank: true,
    ciliRank: 'CiliOffline',
  })
})

it('the runes card has the coin icon, like the menu', async () => {
  const card = (await screen.findByText('Rúnáid')).closest('li')!

  expect(card.querySelector('svg[data-icon]')?.getAttribute('data-icon')).toBe('coins')
})

it('the rank card has the wizard hat icon, like the menu', async () => {
  const card = (await screen.findByText('Rangod')).closest('li')!

  expect(card.querySelector('svg[data-icon]')?.getAttribute('data-icon')).toBe('hat-wizard')
})
