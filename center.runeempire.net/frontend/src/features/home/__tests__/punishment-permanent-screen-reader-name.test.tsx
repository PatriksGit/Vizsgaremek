/**
 * A permanent ban's value is "Végleges", but its screen-reader suffix was the timed ban's "(Kitiltva
 * eddig)", so a screen reader heard "Végleges (Kitiltva eddig)" -- "permanent (banned until)": an end that does not
 * exist. Entry: the overview (HomePage) with the API faked.
 */
import { screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { quietStats, renderAt, serve } from '@/test/overview'

vi.mock('@/features/home/SkinViewer3D', () => ({ default: () => null }))

/** What a screen reader hears of a ban until `until`; null is a permanent one (FindActivePunishment). */
async function punishmentName(until: string | null) {
  serve({
    '/me/stats': quietStats({ punishment: { kind: 'ban', until, issued_at: '2026-11-14T03:30:00Z', issued_by: 'Admin', reason: 'teszt' } }),
  })
  renderAt('/')
  const card = (await screen.findByText('Büntetésed')).closest('li')!
  const button = await vi.waitFor(() => {
    const found = card.querySelector('button')
    if (!found) throw new Error('no value yet')
    return found
  })
  return button.textContent
}

it('a permanent ban is read with its kind ("Végleges (Kitiltás)"), not as "banned until"', async () => {
  const name = await punishmentName(null)
  expect(name).toMatch(/Végleges/)
  expect(name).not.toMatch(/eddig/)
  expect(name).toBe('Végleges (Kitiltás)')
}, 15_000)

it('control: a timed ban reads its end day with "Kitiltva eddig"', async () => {
  expect(await punishmentName('2026-12-01T12:00:00Z')).toBe('2026.12.01. (Kitiltva eddig)')
}, 15_000)
