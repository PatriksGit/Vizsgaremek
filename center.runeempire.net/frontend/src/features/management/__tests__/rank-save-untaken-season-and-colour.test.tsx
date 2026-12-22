/**
 * Regression test. The bug it guards against:
 * the season and the colour are one decision in two fields, but a save counted the two fields apart: a date typed under
 * a choice that was taken back is written over another manager's new date, and a changed date is dropped without a word
 * when another manager made the rank sell all year meanwhile. The same for the colour.
 */
import { focusManager } from '@tanstack/react-query'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'

import { installFakeBackend } from '@/test/fakeBackend'
import { RANK, renderRankPages } from '@/test/managementRankPages'
import { toastMock } from '@/test/toastMock'

afterEach(() => {
  cleanup()
  focusManager.setFocused(undefined)
})

type Stored = { season_ends_on: string | null; own_color: string | null }
/** Opens the editor over `before`; `typing` is done; another manager stores `meanwhile`; then the description is saved. */
async function saved(before: Stored, typing: () => void, meanwhile: Partial<Stored>) {
  const server = { rank: { ...RANK, ...before }, body: null as null | { season_ends_on: string | null; color: string | null } }
  installFakeBackend({
    'GET /management/ranks/archmage': () => ({ status: 200, data: { data: server.rank } }),
    'PUT /management/ranks/archmage': (config) => {
      server.body = JSON.parse(config.data as string) as typeof server.body
      return { status: 200, data: { data: server.rank } }
    },
  })
  renderRankPages()
  await screen.findByLabelText('Név')
  typing()
  server.rank = { ...server.rank, ...meanwhile, name: 'Archmage II' }
  act(() => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
  })
  await screen.findByRole('heading', { name: 'Archmage II' })
  type('Leírás', 'Repülés és teleport')
  fireEvent.click(screen.getByRole('button', { name: 'Mentés' }))
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
  return server.body
}

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const choose = (name: string | RegExp) => fireEvent.click(screen.getByRole('radio', { name }))

const YEAR_ROUND: Stored = { season_ends_on: null, own_color: null }

it("repro: a date typed under a choice taken back does not overwrite another manager's new date", async () => {
  const body = await saved(
    YEAR_ROUND,
    () => {
      choose('Szezonális, lejárati dátummal')
      type('Szezon vége', '2027-01-31')
      choose('Egész évben kapható')
    },
    { season_ends_on: '2027-06-30' },
  )
  expect(body?.season_ends_on).toBe('2027-06-30')
})

it('repro: a changed last day is saved even if another manager made the rank sell all year meanwhile', async () => {
  const body = await saved({ season_ends_on: '2027-01-31', own_color: null }, () => type('Szezon vége', '2027-02-28'), { season_ends_on: null })
  expect(body?.season_ends_on).toBe('2027-02-28')
})

it("repro: a hex typed under a choice taken back does not overwrite another manager's new colour", async () => {
  const body = await saved(
    YEAR_ROUND,
    () => {
      choose('Saját szín')
      type('Saját szín hex kódja', '#112233')
      choose(/LuckPerms színe/)
    },
    { own_color: '#445566' },
  )
  expect(body?.color).toBe('#445566')
})

it("control: without that typing another manager's date and colour survive the save", async () => {
  const body = await saved(YEAR_ROUND, () => {}, { season_ends_on: '2027-06-30', own_color: '#445566' })
  expect(body?.season_ends_on).toBe('2027-06-30')
  expect(body?.color).toBe('#445566')
})
