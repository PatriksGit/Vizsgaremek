/**
 * Regression test. The bug it guards against:
 * "Az új jelszó nem lehet ugyanaz, mint a jelenlegi." stays red under Új jelszó after the player corrected the
 * current password, which made the new one right. (The other pair, Új jelszó / Új jelszó újra, clears both ways.)
 */
import { screen } from '@testing-library/react'
import { expect, it } from 'vitest'

import { settle } from '@/test/settle'
import '@/test/toastMock'

import { fillAndSave, openPasswordFormInApp, type } from './settingsPage'

const SAME = 'Az új jelszó nem lehet ugyanaz, mint a jelenlegi.'

it('correcting the current password clears "same as the current one"', { timeout: 15_000 }, async () => {
  await openPasswordFormInApp({})
  fillAndSave('Uj-Jelszo-2026', 'Uj-Jelszo-2026')
  await settle(200)
  expect(screen.queryByText(SAME)).not.toBeNull()

  type('Jelenlegi jelszó', 'Regi-Jelszo-1')
  await settle(200)
  expect(screen.queryByText(SAME)).toBeNull()
})

it('correcting the new password clears it', { timeout: 15_000 }, async () => {
  await openPasswordFormInApp({})
  fillAndSave('Regi-Jelszo-1', 'Regi-Jelszo-1')
  await settle(200)
  expect(screen.queryByText(SAME)).not.toBeNull()

  type('Új jelszó', 'Uj-Jelszo-2026')
  await settle(200)
  expect(screen.queryByText(SAME)).toBeNull()
})

it('nothing is red before the first Mentés', { timeout: 15_000 }, async () => {
  await openPasswordFormInApp({})
  type('Jelenlegi jelszó', 'a')
  await settle(200)
  expect(screen.queryAllByRole('alert')).toEqual([])
})
