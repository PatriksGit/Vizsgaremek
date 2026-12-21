/**
 * Review 2026-12-20 B4-1 path2: the player page's Büntetések table with a punishment kind it does not know (a later
 * backend's warning or kick). The type cell was empty: staff saw a punishment without saying what it was. It now shows
 * the kind's own name, like the Napló's unknown kinds (logKinds kindOf). Control: a known kind keeps its Hungarian label.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { PunishmentsCard } from '@/features/management/PlayerPunishments'
import type { PlayerPunishment } from '@/features/management/playersApi'
import { stubBrowserApis } from '@/test/fakeBackend'

const row = (kind: string) =>
  ({ kind, active: false, reason: 'AFK', issued_by: 'Runamester', issued_at: '2026-12-01T10:00:00Z', until: null }) as unknown as PlayerPunishment

beforeEach(() => {
  stubBrowserApis()
})

afterEach(() => {
  cleanup()
})

it('repro: an unknown kind is named, not left blank', () => {
  render(<PunishmentsCard punishments={[row('kick')]} />)
  expect(screen.getAllByText('kick').length).toBeGreaterThan(0)
})

it('control: a known kind keeps its label', () => {
  render(<PunishmentsCard punishments={[row('mute')]} />)
  expect(screen.getAllByText('Némítás').length).toBeGreaterThan(0)
})
