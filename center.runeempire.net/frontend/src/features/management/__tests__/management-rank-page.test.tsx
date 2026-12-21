/**
 * One rank's edit page (Rangok tool, 2026-11-30; the cards and the live preview of the 2026-12-01 Management
 * redesign; the 2026-12-03 restyle: the preview as a popup, the image tiles, a deletable GIF): the
 * form filled from this visit's answer, the save (the colour included, text typed meanwhile kept), Elvetés, the
 * preview, the two image tiles that upload and remove at once (the browser's checks first, the prefix trimmed), the
 * confirmed delete, and the way back to the list when the rank is gone (not once the manager left).
 */
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { MANAGEMENT_PAGES } from '@/config/nav'
import { ManagementRankPage } from '@/features/management/ranks/ManagementRankPage'
import {
  GIF_MAX_BYTES,
  GIF_NOT_GIF,
  GIF_TOO_BIG,
  PREFIX_EMPTY,
  PREFIX_MAX_BYTES,
  PREFIX_NOT_PNG,
  PREFIX_TOO_BIG,
  PREFIX_UNREADABLE,
} from '@/features/management/ranks/rankImages'
import { countFormat } from '@/lib/budapest'
import { installFakeBackend, type Handler, type Reply } from '@/test/fakeBackend'
import { matchOnly, PHONE } from '@/test/media'
import { toastMock } from '@/test/toastMock'

// jsdom has no canvas: only the canvas half of the trim is faked, the pure trimTransparent stays real.
const trimMock = vi.hoisted(() => vi.fn())
vi.mock('@/features/management/ranks/trimTransparent', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/management/ranks/trimTransparent')>()),
  trimmedPng: trimMock,
}))

afterEach(() => {
  cleanup()
  trimMock.mockReset()
})

/** One rank as GET /management/ranks/{rank} sends it. */
type Wire = {
  group: string
  name: string
  details: string
  gif_url: string | null
  prefix_url: string | null
  prices: Array<{ days: number; runes: number }>
  season_ends_at: string | null
  color: string | null
  weight: number | null
  season_ends_on: string | null
  own_color: string | null
  luckperms_color: string | null
  holders: number | null
}

const ARCHMAGE: Wire = {
  group: 'archmage',
  name: 'Archmage',
  details: '## Globális\n- Repülés',
  gif_url: '/storage/ranks/archmage.gif',
  prefix_url: '/storage/ranks/archmage.png',
  prices: [
    { days: 30, runes: 500 },
    { days: 90, runes: 1300 },
  ],
  season_ends_at: '2026-12-26T22:59:59Z',
  color: '#9B7BFF',
  weight: 20,
  season_ends_on: '2026-12-26',
  own_color: null,
  luckperms_color: '#9B7BFF',
  holders: 3,
}

const ACCOUNT = {
  uuid: '00000000-0000-0000-0000-000000000042',
  username: 'tester',
  display_name: 'Tester',
  email: null,
  two_factor_enabled: false,
  can_manage: true,
  registered_at: null,
}

const ok = (rank: Wire): Reply => ({ status: 200, data: { data: rank } })
const pending = () => new Promise<Reply>(() => {})
const gone: Reply = { status: 404, data: { message: 'A rang már nem létezik.', code: 'ranks.not_found' } }
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function Where() {
  const location = useLocation()
  return <p>{`at ${location.pathname}`}</p>
}

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

function renderPage(
  routes: Record<string, Handler> = {},
  rank: Wire = ARCHMAGE,
  entry = `/management/gazdasag/rangok/${rank.group}`,
  client = newClient(),
) {
  const calls = installFakeBackend({ [`GET /management/ranks/${encodeURIComponent(rank.group)}`]: () => ok(rank), ...routes })
  // RankPreview shows the player's own head and name.
  client.setQueryData(['account'], ACCOUNT)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        {/* The frame's menu and the address, so a test can leave the page while a request is on its way. */}
        <Link to="/management/naplo">Ugrás a Naplóra</Link>
        <Where />
        <Routes>
          <Route path="management/gazdasag/rangok/:group" element={<ManagementRankPage />} />
          <Route path="management/gazdasag" element={<h1>Rangok listája</h1>} />
          <Route path="management/naplo" element={<h1>Napló oldal</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return calls
}

const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement
const radio = (name: string | RegExp) => screen.getByRole('radio', { name }) as HTMLInputElement
/** The preview is a popup now (2026-12-03 restyle): "Előnézet" in the bottom bar opens it. */
const preview = () => screen.getByRole('dialog', { name: 'Előnézet' })
async function openPreview() {
  fireEvent.click(screen.getByRole('button', { name: 'Előnézet' }))
  return screen.findByRole('dialog', { name: 'Előnézet' })
}
/** The modal popup hides the page from the role queries, so a test closes it before it types on. */
async function closePreview() {
  fireEvent.click(within(preview()).getByRole('button', { name: 'Bezárás' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}
const loaded = async () => (await screen.findByLabelText('Név')) as HTMLInputElement
const gif = (size = 1024, type = 'image/gif') => new File([new Uint8Array(size)], 'banner.gif', { type })
const png = (bytes: number[] = PNG_SIGNATURE, type = 'image/png') =>
  new File([new Uint8Array([...bytes, 0, 0, 0, 13])], 'prefix.png', { type })
const pick = (label: string, file: File) => fireEvent.change(input(label), { target: { files: [file] } })
const fieldAlert = (text: string) => screen.findByText(text, { selector: '[role="alert"]' })
const saveButton = () => screen.getByRole('button', { name: /^Mentés/ })
/** Mentés and Elvetés stay focusable while they are off, so aria-disabled says it. */
const isOff = (button: HTMLElement) => button.getAttribute('aria-disabled') === 'true'

it('fills the form with the stored rank', async () => {
  renderPage()

  expect((await loaded()).value).toBe('Archmage')
  expect(await screen.findByRole('heading', { level: 1, name: 'Archmage' })).toBeTruthy()
  const group = input('LuckPerms csoport')
  expect(group.value).toBe('archmage')
  // Fixed: disabled, so it takes no click, caret or Tab stop (not merely read-only).
  expect(group.disabled).toBe(true)
  expect(input('1. időtartam ára rúnában').value).toBe('500')
  expect(input('2. időtartam ára rúnában').value).toBe('1300')
  expect(radio('Szezonális, lejárati dátummal').checked).toBe(true)
  expect(input('Szezon vége').value).toBe('2026-12-26')
  expect(input('Leírás').value).toBe('## Globális\n- Repülés')
  // No colour of its own: LuckPerms' is the choice, and the cards stand under their titles.
  expect(radio('LuckPerms színe #9B7BFF').checked).toBe(true)
  for (const title of ['Alapadatok', 'Ár és elérhetőség', 'Mit kap a játékos?', 'Képek']) {
    expect(screen.getByRole('heading', { level: 2, name: title })).toBeTruthy()
  }
})

it('opens a group with + and . from its encoded address', async () => {
  const calls = renderPage({}, { ...ARCHMAGE, group: 'vip+.x', name: 'Vip' }, '/management/gazdasag/rangok/vip%2B.x')

  expect((await loaded()).value).toBe('Vip')
  expect(calls).toContain('GET /management/ranks/vip%2B.x')
})

it('shows the load failure', async () => {
  renderPage({ 'GET /management/ranks/archmage': () => ({ status: 500 }) })

  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toBe('Nem sikerült betölteni a rangot.')
  expect(alert.textContent).not.toContain('később')
  expect(screen.getByRole('button', { name: 'Újrapróbálás' })).toBeTruthy()
  expect(screen.queryByLabelText('Név')).toBeNull()
  cleanup()

  // An answer the page cannot read is no ApiError: the same sentence.
  renderPage({ 'GET /management/ranks/archmage': () => ({ status: 200, data: {} }) })
  expect((await screen.findByRole('alert')).textContent).toBe('Nem sikerült betölteni a rangot.')
  expect(screen.queryByLabelText('Név')).toBeNull()
})

it.each(['ranks.not_found', 'not_found'])('an unknown group says so (404 %s)', async (code) => {
  renderPage({ 'GET /management/ranks/archmage': () => ({ status: 404, data: { message: 'Nem található.', code } }) })

  expect(await screen.findByText('Nincs ilyen rang.')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Vissza a rangok listájához' }).getAttribute('href')).toBe(MANAGEMENT_PAGES.economy)
  expect(screen.queryByLabelText('Név')).toBeNull()
})

it('saves the text and toasts', async () => {
  let body: unknown
  renderPage({
    'PUT /management/ranks/archmage': (config) => {
      body = JSON.parse(config.data as string)
      return ok({ ...ARCHMAGE, name: 'Archmage II', season_ends_at: null, season_ends_on: null })
    },
  })

  fireEvent.change(await loaded(), { target: { value: '  Archmage II ' } })
  fireEvent.change(input('1. időtartam ára rúnában'), { target: { value: '600' } })
  // The season goes with the year-round choice (an emptied date of a seasonal rank is refused now).
  fireEvent.click(radio('Egész évben kapható'))
  fireEvent.click(saveButton())

  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
  expect(body).toEqual({
    name: 'Archmage II',
    details: '## Globális\n- Repülés',
    prices: [
      { days: 30, runes: 600 },
      { days: 90, runes: 1300 },
    ],
    season_ends_on: null,
    color: null,
  })
  expect(input('Név').value).toBe('Archmage II')
  // The answer has no season: the form shows the year-round choice and no date field.
  expect(radio('Egész évben kapható').checked).toBe(true)
  expect(screen.queryByLabelText('Szezon vége')).toBeNull()
  expect(await screen.findByRole('heading', { level: 1, name: 'Archmage II' })).toBeTruthy()
})

it('shows a refused field under it', async () => {
  renderPage({
    'PUT /management/ranks/archmage': () => ({
      status: 422,
      data: {
        message: 'A második ár hibás.',
        code: 'validation_failed',
        errors: { 'prices.1.runes': ['A második ár hibás.'], season_ends_on: ['A szezon vége hibás.'] },
      },
    }),
  })

  await loaded()
  fireEvent.click(saveButton())

  expect(await fieldAlert('A második ár hibás.')).toBeTruthy()
  expect(await fieldAlert('A szezon vége hibás.')).toBeTruthy()
  expect(input('2. időtartam ára rúnában').getAttribute('aria-invalid')).toBe('true')
  expect(input('Szezon vége').getAttribute('aria-invalid')).toBe('true')
  expect(toastMock.success).not.toHaveBeenCalled()
})

it('a season end after 2037 is refused in the form', async () => {
  const calls = renderPage()

  await loaded()
  fireEvent.change(input('Szezon vége'), { target: { value: '2038-01-01' } })
  fireEvent.click(saveButton())
  expect(await fieldAlert('A szezon vége legkésőbb 2037.12.31. lehet.')).toBeTruthy()

  fireEvent.change(input('Szezon vége'), { target: { value: '1999-12-31' } })
  fireEvent.click(saveButton())
  expect(await fieldAlert('A szezon vége legkorábban 2000.01.01. lehet.')).toBeTruthy()
  expect(calls.some((call) => call.startsWith('PUT'))).toBe(false)
})

it('a half-typed season end is refused, not sent as an empty season', async () => {
  const calls = renderPage({ 'PUT /management/ranks/archmage': () => ok(ARCHMAGE) })

  await loaded()
  const date = input('Szezon vége')
  // A real browser reads a half-typed date as '' with validity.badInput; jsdom never sets it itself.
  fireEvent.change(date, { target: { value: '' } })
  Object.defineProperty(date, 'validity', { configurable: true, value: { badInput: true } })
  fireEvent.click(saveButton())

  expect(await fieldAlert('Szezon vége formátuma érvénytelen.')).toBeTruthy()
  expect(calls.some((call) => call.startsWith('PUT'))).toBe(false)
  expect(saveButton().textContent).toBe('Mentés')
})

it('a negative price gets the minimum line', async () => {
  const calls = renderPage()

  await loaded()
  fireEvent.change(input('1. időtartam ára rúnában'), { target: { value: '-5' } })
  fireEvent.change(input('2. időtartam ára rúnában'), { target: { value: '1.5' } })
  fireEvent.click(saveButton())

  expect(await fieldAlert('Ár legalább 1 legyen.')).toBeTruthy()
  expect(await fieldAlert('Ár egész szám legyen.')).toBeTruthy()
  expect(calls.some((call) => call.startsWith('PUT'))).toBe(false)
})

it('a failed save without a field says so in a toast, not in the form', async () => {
  renderPage({
    'PUT /management/ranks/archmage': () => ({ status: 429, data: { message: 'Túl sok kérés.', code: 'too_many_requests' } }),
  })

  await loaded()
  fireEvent.click(saveButton())

  await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith('Túl sok kérés.', expect.anything()))
  expect(screen.queryByRole('alert')).toBeNull()
})

it('the preview follows the typed Markdown', async () => {
  renderPage()

  await loaded()
  expect(within(await openPreview()).getByRole('heading', { name: 'Globális' })).toBeTruthy()
  await closePreview()
  fireEvent.change(input('Leírás'), { target: { value: '## Új' } })

  expect(await within(await openPreview()).findByRole('heading', { name: 'Új' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Globális' })).toBeNull()
})

it('a GIF over 5 MB is refused without a request', async () => {
  const calls = renderPage()

  await loaded()
  pick('GIF fájl', gif(GIF_MAX_BYTES + 1))

  expect(await fieldAlert(GIF_TOO_BIG)).toBeTruthy()
  expect(calls.some((call) => call.startsWith('POST'))).toBe(false)
})

it('a file that is not a GIF is refused', async () => {
  const calls = renderPage()

  await loaded()
  pick('GIF fájl', gif(1024, 'image/png'))

  expect(await fieldAlert(GIF_NOT_GIF)).toBeTruthy()
  expect(calls.some((call) => call.startsWith('POST'))).toBe(false)
})

it('a prefix that is not a PNG is refused', async () => {
  const calls = renderPage()

  await loaded()
  pick('Prefix kép fájl', png([0xff, 0xd8, 0xff, 0xe0], 'image/jpeg'))

  expect(await fieldAlert(PREFIX_NOT_PNG)).toBeTruthy()
  expect(trimMock).not.toHaveBeenCalled()
  expect(calls.some((call) => call.startsWith('POST'))).toBe(false)
})

it('a JPEG renamed to .png is refused', async () => {
  const calls = renderPage()

  await loaded()
  pick('Prefix kép fájl', png([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]))

  expect(await fieldAlert(PREFIX_NOT_PNG)).toBeTruthy()
  expect(trimMock).not.toHaveBeenCalled()
  expect(calls.some((call) => call.startsWith('POST'))).toBe(false)
})

it('uploads the trimmed prefix', async () => {
  const picked = png()
  const trimmed = new File([new Uint8Array(PNG_SIGNATURE)], 'prefix.png', { type: 'image/png' })
  trimMock.mockResolvedValue(trimmed)
  let sent: unknown
  renderPage({
    'POST /management/ranks/archmage/prefix': (config) => {
      sent = (config.data as FormData).get('prefix')
      return ok({ ...ARCHMAGE, prefix_url: '/storage/ranks/archmage-2.png' })
    },
  })

  await loaded()
  pick('Prefix kép fájl', picked)

  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Prefix kép lecserélve.'))
  expect(trimMock).toHaveBeenCalledWith(picked)
  expect(sent).toBe(trimmed)
})

it('a fully transparent prefix is refused', async () => {
  trimMock.mockResolvedValue(null)
  const calls = renderPage()

  await loaded()
  pick('Prefix kép fájl', png())

  expect(await fieldAlert(PREFIX_EMPTY)).toBeTruthy()
  expect(calls.some((call) => call.startsWith('POST'))).toBe(false)
})

it('a prefix that cannot be read says so', async () => {
  trimMock.mockRejectedValue(new Error('boom'))
  renderPage()

  await loaded()
  pick('Prefix kép fájl', png())

  expect(await fieldAlert(PREFIX_UNREADABLE)).toBeTruthy()
  expect(screen.queryByText(/boom/)).toBeNull()
})

it('a prefix still over 64 KB after the trim is refused', async () => {
  trimMock.mockResolvedValue(new File([new Uint8Array(PREFIX_MAX_BYTES + 1)], 'prefix.png', { type: 'image/png' }))
  const calls = renderPage()

  await loaded()
  pick('Prefix kép fájl', png())

  expect(await fieldAlert(PREFIX_TOO_BIG)).toBeTruthy()
  expect(calls.some((call) => call.startsWith('POST'))).toBe(false)
})

it('the file input is emptied after every pick', async () => {
  renderPage({ 'POST /management/ranks/archmage/gif': () => ok(ARCHMAGE) })

  await loaded()
  const element = input('GIF fájl')
  const set = vi.fn()
  Object.defineProperty(element, 'value', { configurable: true, get: () => '', set })

  pick('GIF fájl', gif(1024, 'image/png'))
  await fieldAlert(GIF_NOT_GIF)
  expect(set).toHaveBeenCalledTimes(1)
  expect(set).toHaveBeenLastCalledWith('')

  pick('GIF fájl', gif())
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('GIF lecserélve.'))
  expect(set).toHaveBeenCalledTimes(2)
  expect(set).toHaveBeenLastCalledWith('')
})

it('the upload button is busy while it uploads', async () => {
  renderPage({ 'POST /management/ranks/archmage/gif': pending })

  await loaded()
  pick('GIF fájl', gif())

  const button = screen.getByRole('button', { name: 'Csere: GIF' }) as HTMLButtonElement
  await waitFor(() => expect(button.textContent).toBe('Feltöltés…'))
  expect(button.disabled).toBe(true)
})

it('the empty tile keeps its name while its first image uploads', async () => {
  renderPage({ 'POST /management/ranks/archmage/gif': pending }, { ...ARCHMAGE, gif_url: null })

  await loaded()
  pick('GIF fájl', gif())

  // The text says what happens, the name stays the tile's (like the filled tile's "Csere: GIF").
  const button = screen.getByRole('button', { name: 'GIF kiválasztása' }) as HTMLButtonElement
  await waitFor(() => expect(button.textContent).toBe('Feltöltés…'))
  expect(button.disabled).toBe(true)
  expect(screen.getByRole('button', { name: 'GIF kiválasztása' })).toBe(button)
})

it.each([
  ['GIF', 'gif', 'GIF fájl', gif, 'GIF feltöltve.'],
  ['prefix', 'prefix', 'Prefix kép fájl', png, 'Prefix kép feltöltve.'],
])('the first %s is said to be uploaded, not replaced', async (_, part, label, file, text) => {
  trimMock.mockResolvedValue(png())
  const empty = { ...ARCHMAGE, gif_url: null, prefix_url: null }
  renderPage({ [`POST /management/ranks/archmage/${part}`]: () => ok({ ...empty, [`${part}_url`]: '/new' }) }, empty)

  await loaded()
  pick(label, file())

  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith(text))
})

it('an upload keeps the typed text', async () => {
  renderPage({ 'POST /management/ranks/archmage/gif': () => ok({ ...ARCHMAGE, gif_url: '/storage/ranks/archmage-2.gif' }) })

  fireEvent.change(await loaded(), { target: { value: 'Gépelt név' } })
  pick('GIF fájl', gif())

  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('GIF lecserélve.'))
  // The GIF tile shows the stored image under the stored name; the preview's banner carries the typed one.
  const gifField = screen.getByRole('region', { name: 'GIF' })
  await waitFor(() =>
    expect(within(gifField).getByRole('img', { name: 'Archmage GIF' }).getAttribute('src')).toBe('/storage/ranks/archmage-2.gif'),
  )
  expect(input('Név').value).toBe('Gépelt név')
  expect(within(await openPreview()).getByRole('img', { name: 'Gépelt név rang animációja' }).getAttribute('src')).toBe(
    '/storage/ranks/archmage-2.gif',
  )
})

it('removes the prefix', async () => {
  renderPage({ 'DELETE /management/ranks/archmage/prefix': () => ok({ ...ARCHMAGE, prefix_url: null }) })

  await loaded()
  fireEvent.click(screen.getByRole('button', { name: 'Eltávolítás: prefix kép' }))

  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Prefix kép eltávolítva.'))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Eltávolítás: prefix kép' })).toBeNull())
  cleanup()

  // A rank without a prefix: the empty tile is the upload target, with nothing to remove.
  renderPage({}, { ...ARCHMAGE, prefix_url: null })
  await loaded()
  expect(screen.getByRole('button', { name: 'Prefix kép kiválasztása' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Csere: prefix kép' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Eltávolítás: prefix kép' })).toBeNull()
})

it('an existing rank\'s GIF can be removed and then the tile offers GIF kiválasztása', async () => {
  let release: () => void = () => {}
  const calls = renderPage({
    'DELETE /management/ranks/archmage/gif': () =>
      new Promise<Reply>((resolve) => {
        release = () => resolve(ok({ ...ARCHMAGE, gif_url: null }))
      }),
  })

  await loaded()
  const gifField = screen.getByRole('region', { name: 'GIF' })
  expect(within(gifField).getByRole('img', { name: 'Archmage GIF' })).toBeTruthy()
  const remove = within(gifField).getByRole('button', { name: 'Eltávolítás: GIF' })
  // Two clicks before any render (one act: React renders the disabled X only after both), so only the lock can stop
  // the second DELETE.
  act(() => {
    fireEvent.click(remove)
    fireEvent.click(remove)
  })
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  expect(calls.filter((call) => call === 'DELETE /management/ranks/archmage/gif')).toHaveLength(1)

  await act(async () => release())
  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('GIF eltávolítva.'))
  expect(await within(gifField).findByRole('button', { name: 'GIF kiválasztása' })).toBeTruthy()
  expect(within(gifField).queryByRole('img')).toBeNull()
  expect(within(gifField).queryByRole('button', { name: 'Eltávolítás: GIF' })).toBeNull()
  expect(calls.filter((call) => call === 'DELETE /management/ranks/archmage/gif')).toHaveLength(1)
  // The preview's banner strip stays empty: no GIF to show.
  expect(within(await openPreview()).queryByRole('img', { name: 'Archmage rang animációja' })).toBeNull()
})

it('a filled image tile keeps its image clear of the Eltávolítás button', async () => {
  renderPage()

  await loaded()
  // Seen in a browser: the button covered the image's top, and at 200 % text its rem padding
  // made it wider than the tile. jsdom has no layout, so the classes are the only unit check.
  for (const name of ['GIF', 'Prefix kép']) {
    const remove = within(screen.getByRole('region', { name })).getByRole('button', { name: /^Eltávolítás: / })
    expect(remove.parentElement?.className).toContain('pt-14 md:pt-12')
    expect(remove.className).toContain('px-2.5')
  }
})

it('deletes after the confirmation and returns to the list', async () => {
  const calls = renderPage({ 'DELETE /management/ranks/archmage': () => ({ status: 204 }) })

  await loaded()
  fireEvent.click(screen.getByRole('button', { name: 'Rang törlése' }))
  const confirm = await screen.findByRole('alertdialog')
  expect(within(confirm).getByText('Rang törlése: Archmage')).toBeTruthy()
  fireEvent.click(within(confirm).getByRole('button', { name: 'Törlés' }))

  expect(await screen.findByRole('heading', { name: 'Rangok listája' })).toBeTruthy()
  expect(toastMock.success).toHaveBeenCalledWith('Rang törölve.')
  const deleted = calls.indexOf('DELETE /management/ranks/archmage')
  expect(deleted).toBeGreaterThan(-1)
  expect(calls.slice(deleted)).not.toContain('GET /management/ranks/archmage')
})

describe('delete confirm', () => {
  async function confirmText(holders: number | null) {
    renderPage({}, { ...ARCHMAGE, holders })
    await loaded()
    fireEvent.click(screen.getByRole('button', { name: 'Rang törlése' }))
    return (await screen.findByRole('alertdialog')).textContent ?? ''
  }

  it('titles the rank and says what happens', async () => {
    const text = await confirmText(30)
    expect(text).toContain('Rang törlése: Archmage')
    expect(text).not.toContain('a(z)')
    expect(text).toContain('A rang lekerül a boltból, a GIF-je és a prefix képe is törlődik.')
    expect(text).toContain('30 játékosnak most megvan: a játékban megtartják, amíg le nem jár.')
    expect(text).toContain('Ez nem vonható vissza.')
  })

  it('names only the images the rank has', async () => {
    renderPage({}, { ...ARCHMAGE, prefix_url: null })
    await loaded()
    fireEvent.click(screen.getByRole('button', { name: 'Rang törlése' }))
    let text = (await screen.findByRole('alertdialog')).textContent ?? ''
    expect(text).toContain('A rang lekerül a boltból, a GIF-je is törlődik.')
    expect(text).not.toContain('prefix')
    cleanup()

    renderPage({}, { ...ARCHMAGE, gif_url: null })
    await loaded()
    fireEvent.click(screen.getByRole('button', { name: 'Rang törlése' }))
    text = (await screen.findByRole('alertdialog')).textContent ?? ''
    expect(text).toContain('A rang lekerül a boltból, a prefix képe is törlődik.')
    expect(text).not.toContain('GIF-je')
    cleanup()

    renderPage({}, { ...ARCHMAGE, gif_url: null, prefix_url: null })
    await loaded()
    fireEvent.click(screen.getByRole('button', { name: 'Rang törlése' }))
    text = (await screen.findByRole('alertdialog')).textContent ?? ''
    expect(text).toContain('A rang lekerül a boltból. ')
    expect(text).not.toContain('törlődik')
  })

  it('words the holder count for one, none and unknown', async () => {
    expect(await confirmText(1)).toContain('1 játékosnak most megvan: a játékban megtartja, amíg le nem jár.')
    cleanup()
    expect(await confirmText(0)).toContain('Most egyik játékosnak sincs meg.')
    cleanup()
    expect(await confirmText(null)).toContain('Most nem látszik, hány játékosnak van meg.')
  })

  it('groups a large count like the rest of the site', async () => {
    expect(await confirmText(12345)).toContain(`${countFormat.format(12345)} játékosnak most megvan`)
  })

  it('on a phone sits in its own block away from Mentés', async () => {
    const restore = matchOnly(PHONE)
    try {
      renderPage()
      await loaded()
      const remove = screen.getByRole('button', { name: 'Rang törlése' })
      const bar = saveButton().parentElement as HTMLElement
      expect(bar.contains(remove)).toBe(false)
      expect(remove.closest('[data-delete-block]')).not.toBeNull()
      expect(remove.closest('[data-delete-block]')?.contains(saveButton())).toBe(false)
    } finally {
      restore()
    }
  })

  it('from md up stays in the bar beside Mentés', async () => {
    renderPage()
    await loaded()
    expect(screen.getByRole('button', { name: 'Rang törlése' }).closest('[data-delete-block]')).toBeNull()
  })
})

it('Mégse sends nothing', async () => {
  const calls = renderPage()

  await loaded()
  fireEvent.click(screen.getByRole('button', { name: 'Rang törlése' }))
  fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Mégse' }))

  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(calls.some((call) => call.startsWith('DELETE'))).toBe(false)
})

it('a double click saves once', async () => {
  const calls = renderPage({ 'PUT /management/ranks/archmage': pending })

  await loaded()
  const button = saveButton()
  fireEvent.click(button)
  fireEvent.click(button)

  await waitFor(() => expect(button.textContent).toBe('Mentés…'))
  expect(isOff(button)).toBe(true)
  fireEvent.click(button)
  await waitFor(() => expect(calls.filter((call) => call === 'PUT /management/ranks/archmage')).toHaveLength(1))
  // Validation is async: give a second submit every chance to get through.
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(calls.filter((call) => call === 'PUT /management/ranks/archmage')).toHaveLength(1)
})

it('a double click deletes once', async () => {
  const calls = renderPage({ 'DELETE /management/ranks/archmage': pending })

  await loaded()
  fireEvent.click(screen.getByRole('button', { name: 'Rang törlése' }))
  const button = within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Törlés' })
  fireEvent.click(button)
  fireEvent.click(button)

  await waitFor(() => expect(button.textContent).toBe('Törlés…'))
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(calls.filter((call) => call === 'DELETE /management/ranks/archmage')).toHaveLength(1)
})

it('a write on a deleted rank returns to the list', async () => {
  renderPage({ 'PUT /management/ranks/archmage': () => gone })

  await loaded()
  fireEvent.click(saveButton())

  expect(await screen.findByRole('heading', { name: 'Rangok listája' })).toBeTruthy()
  expect(toastMock.error).toHaveBeenCalledWith('A rang már nem létezik.', expect.anything())
  cleanup()
  vi.clearAllMocks()

  renderPage({ 'POST /management/ranks/archmage/gif': () => gone })
  await loaded()
  pick('GIF fájl', gif())

  expect(await screen.findByRole('heading', { name: 'Rangok listája' })).toBeTruthy()
  expect(toastMock.error).toHaveBeenCalledWith('A rang már nem létezik.', expect.anything())
})

it('the header leads back to Gazdaság and names the rank in its h1', async () => {
  renderPage()

  await loaded()
  // The "vékony fejléc" (owner 2026-12-04): "← Gazdaság / <rank>" above the form.
  expect(screen.getByRole('link', { name: 'Gazdaság' }).getAttribute('href')).toBe(MANAGEMENT_PAGES.economy)
  expect(screen.getByRole('heading', { level: 1, name: 'Archmage' })).toBeTruthy()
})

it('Előnézet opens the shop card built from the typed values', async () => {
  renderPage()

  fireEvent.change(await loaded(), { target: { value: 'Főmágus' } })
  fireEvent.click(radio('Saját szín'))
  fireEvent.change(input('Saját szín hex kódja'), { target: { value: '#112233' } })
  fireEvent.change(input('2. időtartam ára rúnában'), { target: { value: '1400' } })
  fireEvent.change(input('Leírás'), { target: { value: '## Globális\n- Repülés\n- Kit minden nap' } })

  const dialog = await openPreview()
  expect(within(dialog).getByRole('heading', { level: 3, name: 'Főmágus' }).style.color).toBe('rgb(17, 34, 51)')
  expect(within(dialog).getByRole('article').style.getPropertyValue('--c')).toBe('#112233')
  fireEvent.click(within(dialog).getByRole('radio', { name: /^90 nap/ }))
  expect(within(dialog).getByText('1400 rúna')).toBeTruthy()
  expect(within(dialog).getByText('Kit minden nap', { selector: 'li' })).toBeTruthy()
  await closePreview()

  // The picker is bound to the same field: a pick shows in the hex box and in the preview.
  fireEvent.input(input('Színválasztó'), { target: { value: '#445566' } })
  expect(input('Saját szín hex kódja').value).toBe('#445566')
  expect(within(await openPreview()).getByRole('heading', { level: 3, name: 'Főmágus' }).style.color).toBe('rgb(68, 85, 102)')
  await closePreview()

  // A half-typed value never breaks it: the colour falls back, a price that is not a whole number counts as 0.
  fireEvent.change(input('Saját szín hex kódja'), { target: { value: '#12' } })
  fireEvent.change(input('2. időtartam ára rúnában'), { target: { value: '1.' } })
  const again = await openPreview()
  expect(within(again).getByRole('heading', { level: 3, name: 'Főmágus' }).style.color).toBe('rgb(155, 123, 255)')
  fireEvent.click(within(again).getByRole('radio', { name: /^90 nap/ }))
  expect(within(again).getByText('0 rúna')).toBeTruthy()
})

it('the preview shows the typed season as the shop does, and nothing for a year-round rank', async () => {
  renderPage()
  await loaded()

  // The stored season (2026-12-26): the shop's tag and its fixed last day, from the picked date as typed.
  let dialog = await openPreview()
  expect(within(dialog).getByText('Szezonális')).toBeTruthy()
  expect(within(dialog).getByText('Még vásárolható: 2026.12.26-ig')).toBeTruthy()
  await closePreview()

  // A new date shows at once, unsaved.
  fireEvent.change(input('Szezon vége'), { target: { value: '2027-01-31' } })
  dialog = await openPreview()
  expect(within(dialog).getByText('Még vásárolható: 2027.01.31-ig')).toBeTruthy()
  await closePreview()

  // A date the form would refuse shows no season rather than a wrong one.
  fireEvent.change(input('Szezon vége'), { target: { value: '1999-12-31' } })
  dialog = await openPreview()
  expect(within(dialog).queryByText('Szezonális')).toBeNull()
  expect(within(dialog).queryByText(/Még vásárolható/)).toBeNull()
  await closePreview()

  // Year-round: neither the tag nor the date.
  fireEvent.click(radio('Egész évben kapható'))
  dialog = await openPreview()
  expect(within(dialog).queryByText('Szezonális')).toBeNull()
  expect(within(dialog).queryByText(/Még vásárolható/)).toBeNull()
})

it('the preview closes and the typed values are still in the form', async () => {
  const calls = renderPage()

  fireEvent.change(await loaded(), { target: { value: 'Gépelt név' } })
  fireEvent.change(input('1. időtartam ára rúnában'), { target: { value: '777' } })
  const dialog = await openPreview()
  // Only the popup's own heading and the shop card: no second "Előnézet" heading inside it.
  expect(within(dialog).getAllByRole('heading', { name: 'Előnézet' })).toHaveLength(1)
  await closePreview()

  expect(input('Név').value).toBe('Gépelt név')
  expect(input('1. időtartam ára rúnában').value).toBe('777')
  // Opening and closing it saves nothing.
  expect(calls.some((call) => call.startsWith('PUT'))).toBe(false)
  expect(isOff(screen.getByRole('button', { name: 'Elvetés' }))).toBe(false)
})

it('LuckPerms mode previews the LuckPerms colour', async () => {
  renderPage()

  await loaded()
  expect(radio('LuckPerms színe #9B7BFF').checked).toBe(true)
  // No picker while LuckPerms' own colour is chosen.
  expect(screen.queryByLabelText('Saját szín hex kódja')).toBeNull()
  expect(within(await openPreview()).getByRole('heading', { level: 3, name: 'Archmage' }).style.color).toBe('rgb(155, 123, 255)')
  cleanup()

  // LuckPerms without a colour: "(nincs)", and the preview wears the site gold.
  renderPage({}, { ...ARCHMAGE, color: null, luckperms_color: null })
  await loaded()
  expect(radio('LuckPerms színe (nincs)').checked).toBe(true)
  expect(within(await openPreview()).getByRole('article').style.getPropertyValue('--c')).toBe('var(--primary)')
  cleanup()

  // A rank with its own colour starts on "Saját szín" with that hex.
  renderPage({}, { ...ARCHMAGE, color: '#AA0011', own_color: '#AA0011' })
  await loaded()
  expect(radio('Saját szín').checked).toBe(true)
  expect(input('Saját szín hex kódja').value).toBe('#AA0011')
  expect(input('Színválasztó').value).toBe('#aa0011')
})

it('the colour and the availability are radio groups', async () => {
  renderPage()

  await loaded()
  const color = screen.getByRole('group', { name: 'Szín' })
  const lp = within(color).getByRole('radio', { name: 'LuckPerms színe #9B7BFF' }) as HTMLInputElement
  const own = within(color).getByRole('radio', { name: 'Saját szín' }) as HTMLInputElement
  expect(lp.checked).toBe(true)
  // The LuckPerms colour's swatch stands before its text.
  const swatch = lp.closest('label')!.querySelector('[aria-hidden="true"]') as HTMLElement
  expect(swatch.style.backgroundColor).toBe('rgb(155, 123, 255)')
  fireEvent.click(own)
  expect(own.checked).toBe(true)
  expect(lp.checked).toBe(false)
  expect(input('Saját szín hex kódja').value).toBe('#9B7BFF')

  const availability = screen.getByRole('group', { name: 'Elérhetőség' })
  const year = within(availability).getByRole('radio', { name: 'Egész évben kapható' }) as HTMLInputElement
  const season = within(availability).getByRole('radio', { name: 'Szezonális, lejárati dátummal' }) as HTMLInputElement
  expect(season.checked).toBe(true)
  fireEvent.click(year)
  expect(year.checked).toBe(true)
  expect(season.checked).toBe(false)
})

it('the season date shows only in seasonal mode', async () => {
  renderPage({}, { ...ARCHMAGE, season_ends_at: null, season_ends_on: null })

  await loaded()
  expect(screen.queryByLabelText('Szezon vége')).toBeNull()
  expect(screen.queryByText('Eddig a napig vásárolható meg a rang.')).toBeNull()

  fireEvent.click(radio('Szezonális, lejárati dátummal'))
  const date = input('Szezon vége')
  expect(date.type).toBe('date')
  expect(screen.getByText('Eddig a napig vásárolható meg a rang.').id).toBe(date.getAttribute('aria-describedby'))

  fireEvent.click(radio('Egész évben kapható'))
  expect(screen.queryByLabelText('Szezon vége')).toBeNull()
})

it('the stored 30/90 rank shows two rows, the longer one with its real percent', async () => {
  renderPage()

  await loaded()
  expect(input('1. időtartam napja').value).toBe('30')
  expect(input('1. időtartam ára rúnában').value).toBe('500')
  expect(input('2. időtartam napja').value).toBe('90')
  expect(input('2. időtartam ára rúnában').value).toBe('1300')
  expect(screen.queryByLabelText('3. időtartam napja')).toBeNull()
  // 500 / 30 nap and 1300 / 90 nap: 13% cheaper a day, as the shop's badge says. The shortest row has no % field.
  expect(input('2. időtartam kedvezménye').value).toBe('13')
  expect(screen.queryByLabelText('1. időtartam kedvezménye')).toBeNull()
})

it('the preview lists two rows typed 30 once, without a React key warning', async () => {
  const consoleError = vi.spyOn(console, 'error')
  try {
    renderPage()

    await loaded()
    fireEvent.change(input('2. időtartam napja'), { target: { value: '30' } })
    const dialog = await openPreview()
    expect(within(dialog).getAllByRole('radio', { name: /^30 nap/ })).toHaveLength(1)
    expect(within(dialog).queryByRole('radio', { name: /^90 nap/ })).toBeNull()
    expect(consoleError.mock.calls.some((call) => String(call[0]).includes('same key'))).toBe(false)
  } finally {
    consoleError.mockRestore()
  }
})

it('removing a duration keeps the focus on the rows: the next remove button, else the previous, else Időtartam', async () => {
  renderPage()

  await loaded()
  const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
  const removeRow = (n: number) => {
    const remove = button(`${n}. időtartam törlése`)
    remove.focus()
    fireEvent.click(remove)
  }

  // The last of three rows: the previous row's remove button.
  fireEvent.click(button('Időtartam'))
  removeRow(3)
  await waitFor(() => expect(document.activeElement).toBe(button('2. időtartam törlése')))
  expect(screen.queryByLabelText('3. időtartam napja')).toBeNull()

  // The first of three rows: the next row's (now the first) remove button.
  fireEvent.click(button('Időtartam'))
  removeRow(1)
  await waitFor(() => expect(document.activeElement).toBe(button('1. időtartam törlése')))
  expect(input('1. időtartam napja').value).toBe('90')

  // One row left has no remove button: the add button takes the focus.
  removeRow(1)
  await waitFor(() => expect(document.activeElement).toBe(button('Időtartam')))
  expect(screen.queryByRole('button', { name: /időtartam törlése$/ })).toBeNull()
})

it('Megveszem in the preview is disabled', async () => {
  renderPage()

  await loaded()
  const buy = within(await openPreview()).getByRole('button', { name: 'Megveszem: Archmage, 30 nap' }) as HTMLButtonElement
  expect(buy.disabled).toBe(true)
  fireEvent.click(buy)
  expect(screen.queryByRole('alertdialog')).toBeNull()
})

it('Elvetés brings the saved values back', async () => {
  const calls = renderPage()

  const name = await loaded()
  const discard = screen.getByRole('button', { name: 'Elvetés' })
  expect(isOff(discard)).toBe(true)

  fireEvent.change(name, { target: { value: 'Valami más' } })
  fireEvent.change(input('1. időtartam ára rúnában'), { target: { value: '999' } })
  fireEvent.click(radio('Saját szín'))
  fireEvent.click(radio('Egész évben kapható'))
  expect(isOff(discard)).toBe(false)
  fireEvent.click(discard)

  expect(input('Név').value).toBe('Archmage')
  expect(input('1. időtartam ára rúnában').value).toBe('500')
  expect(radio('LuckPerms színe #9B7BFF').checked).toBe(true)
  expect(input('Szezon vége').value).toBe('2026-12-26')
  await waitFor(() => expect(isOff(discard)).toBe(true))
  expect(calls.some((call) => call.startsWith('PUT'))).toBe(false)
})

it('Mentés sends the colour', async () => {
  let body: Record<string, unknown> | undefined
  renderPage({
    'PUT /management/ranks/archmage': (config) => {
      body = JSON.parse(config.data as string) as Record<string, unknown>
      return ok({ ...ARCHMAGE, color: '#112233', own_color: '#112233' })
    },
  })

  await loaded()
  fireEvent.click(radio('Saját szín'))
  fireEvent.change(input('Saját szín hex kódja'), { target: { value: '#112233' } })
  fireEvent.click(saveButton())

  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
  expect(body?.color).toBe('#112233')
  expect(radio('Saját szín').checked).toBe(true)
})

it('an own colour that is not a full hex is refused in the form', async () => {
  const calls = renderPage()

  await loaded()
  fireEvent.click(radio('Saját szín'))
  fireEvent.change(input('Saját szín hex kódja'), { target: { value: '#1234' } })
  fireEvent.click(saveButton())

  expect(await fieldAlert('A szín #RRGGBB formátumú legyen.')).toBeTruthy()
  expect(calls.some((call) => call.startsWith('PUT'))).toBe(false)
})

it('switching to Egész évben clears the season in the request', async () => {
  let body: Record<string, unknown> | undefined
  renderPage({
    'PUT /management/ranks/archmage': (config) => {
      body = JSON.parse(config.data as string) as Record<string, unknown>
      return ok({ ...ARCHMAGE, season_ends_at: null, season_ends_on: null })
    },
  })

  await loaded()
  fireEvent.click(radio('Egész évben kapható'))
  expect(screen.queryByLabelText('Szezon vége')).toBeNull()
  fireEvent.click(saveButton())

  await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
  expect(body?.season_ends_on).toBeNull()
})

it('a seasonal rank without its last day is refused in the form', async () => {
  const calls = renderPage({}, { ...ARCHMAGE, season_ends_at: null, season_ends_on: null })

  await loaded()
  fireEvent.click(radio('Szezonális, lejárati dátummal'))
  fireEvent.click(saveButton())

  expect(await fieldAlert('Add meg a szezon utolsó napját.')).toBeTruthy()
  expect(calls.some((call) => call.startsWith('PUT'))).toBe(false)
})

it('the form waits for this visit\'s answer', async () => {
  const client = newClient()
  // An earlier visit left the rank in the cache at 500.
  renderPage({}, ARCHMAGE, undefined, client)
  await loaded()
  cleanup()

  // Meanwhile another manager raised it to 900: the cached 500 must not fill the form.
  let release: () => void = () => {}
  renderPage(
    {
      'GET /management/ranks/archmage': () =>
        new Promise<Reply>((resolve) => {
          release = () => resolve(ok({ ...ARCHMAGE, prices: [{ days: 30, runes: 900 }, ARCHMAGE.prices[1]] }))
        }),
    },
    ARCHMAGE,
    undefined,
    client,
  )
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  expect(screen.queryByLabelText('Név')).toBeNull()

  await act(async () => release())
  await loaded()
  expect(input('1. időtartam ára rúnában').value).toBe('900')
})

/** An earlier visit leaves the rank in the client's cache; a few ms pass, so this visit starts after that answer. */
async function visitEarlier(client: QueryClient) {
  renderPage({}, ARCHMAGE, undefined, client)
  await loaded()
  cleanup()
  await act(() => new Promise((resolve) => setTimeout(resolve, 5)))
}

it('a failed answer on this visit does not fill the form from an earlier visit', async () => {
  const client = newClient()
  await visitEarlier(client)

  renderPage({ 'GET /management/ranks/archmage': () => ({ status: 500 }) }, ARCHMAGE, undefined, client)

  expect((await screen.findByRole('alert')).textContent).toBe('Nem sikerült betölteni a rangot.')
  expect(screen.queryByLabelText('Név')).toBeNull()
})

it('a rank deleted since an earlier visit says so instead of opening its cached form', async () => {
  const client = newClient()
  await visitEarlier(client)

  renderPage({ 'GET /management/ranks/archmage': () => gone }, ARCHMAGE, undefined, client)

  expect(await screen.findByText('Nincs ilyen rang.')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Vissza a rangok listájához' })).toBeTruthy()
  expect(screen.queryByLabelText('Név')).toBeNull()
})

it('a later failed refetch keeps the open form and its typed text', async () => {
  let gets = 0
  renderPage({
    'GET /management/ranks/archmage': () => {
      gets += 1
      return gets === 1 ? ok(ARCHMAGE) : { status: 500 }
    },
  })
  fireEvent.change(await loaded(), { target: { value: 'Gépelt név' } })

  // The manager comes back to the tab: the rank is asked again and the answer fails.
  act(() => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
  })
  await waitFor(() => expect(gets).toBe(2))
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  focusManager.setFocused(undefined)

  expect(input('Név').value).toBe('Gépelt név')
  expect(screen.queryByRole('alert')).toBeNull()
})

it('text typed while saving survives the answer', async () => {
  let release: () => void = () => {}
  renderPage({
    'PUT /management/ranks/archmage': (config) => {
      const body = JSON.parse(config.data as string) as { name: string; details: string }
      return new Promise<Reply>((resolve) => {
        release = () => resolve(ok({ ...ARCHMAGE, name: body.name, details: body.details }))
      })
    },
  })

  fireEvent.change(await loaded(), { target: { value: 'Archmage II' } })
  fireEvent.click(saveButton())
  await screen.findByRole('button', { name: 'Mentés…' })

  // The save is slow: the manager goes on writing the text.
  fireEvent.change(input('Leírás'), { target: { value: '## Globális\n- Repülés\n- Kit minden nap' } })
  await act(async () => release())
  await screen.findByRole('button', { name: 'Mentés' })

  expect(input('Leírás').value).toBe('## Globális\n- Repülés\n- Kit minden nap')
  expect(input('Név').value).toBe('Archmage II')
  // What was typed meanwhile is not saved yet: Elvetés can still take it back.
  expect(isOff(screen.getByRole('button', { name: 'Elvetés' }))).toBe(false)
})

it('a price typed while saving survives the answer, like the text does', async () => {
  let release: () => void = () => {}
  renderPage({
    'PUT /management/ranks/archmage': (config) => {
      const body = JSON.parse(config.data as string) as { name: string }
      return new Promise<Reply>((resolve) => {
        release = () => resolve(ok({ ...ARCHMAGE, name: body.name }))
      })
    },
  })

  fireEvent.change(await loaded(), { target: { value: 'Archmage II' } })
  fireEvent.click(saveButton())
  await screen.findByRole('button', { name: 'Mentés…' })

  // The save is slow: the manager changes a price (a nested row, not a top-level field) and the text.
  fireEvent.change(input('2. időtartam ára rúnában'), { target: { value: '1200' } })
  fireEvent.change(input('Leírás'), { target: { value: 'y' } })
  await act(async () => release())
  await screen.findByRole('button', { name: 'Mentés' })

  expect(input('Leírás').value).toBe('y')
  expect(input('2. időtartam ára rúnában').value).toBe('1200')
  // The untouched row keeps the answer's value.
  expect(input('1. időtartam ára rúnában').value).toBe('500')
  // Not saved yet: Elvetés can still take it back.
  expect(isOff(screen.getByRole('button', { name: 'Elvetés' }))).toBe(false)
})

it('a late not-found answer does not pull the manager back', async () => {
  let release: (reply: Reply) => void = () => {}
  const held = () => new Promise<Reply>((resolve) => (release = resolve))

  async function leaveThenAnswerGone() {
    fireEvent.click(screen.getByRole('link', { name: 'Ugrás a Naplóra' }))
    expect(await screen.findByRole('heading', { name: 'Napló oldal' })).toBeTruthy()
    // Another manager deleted the rank meanwhile: the late write answers ranks.not_found.
    await act(async () => release(gone))
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  }

  // Mentés.
  renderPage({ 'PUT /management/ranks/archmage': held })
  await loaded()
  fireEvent.click(saveButton())
  await screen.findByRole('button', { name: 'Mentés…' })
  await leaveThenAnswerGone()

  expect(screen.getByText(/^at /).textContent).toBe('at /management/naplo')
  // The toast still says what happened.
  expect(toastMock.error).toHaveBeenCalledWith('A rang már nem létezik.', expect.anything())
  cleanup()
  vi.clearAllMocks()

  // A GIF upload.
  renderPage({ 'POST /management/ranks/archmage/gif': held })
  await loaded()
  pick('GIF fájl', gif())
  await screen.findByText('Feltöltés…')
  await leaveThenAnswerGone()

  expect(screen.getByText(/^at /).textContent).toBe('at /management/naplo')
  expect(toastMock.error).toHaveBeenCalledWith('A rang már nem létezik.', expect.anything())
})

it('a failed page keeps its failure while it asks again', async () => {
  let gets = 0
  renderPage({
    'GET /management/ranks/archmage': () => {
      gets += 1
      // The second ask (after the focus) is slow.
      return gets === 1 ? gone : new Promise<Reply>((resolve) => setTimeout(() => resolve(gone), 300))
    },
  })
  expect(await screen.findByText('Nincs ilyen rang.')).toBeTruthy()

  // The manager comes back to the tab: the failed query is asked again, and TanStack clears its error meanwhile.
  act(() => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
  })
  await waitFor(() => expect(gets).toBe(2))

  expect(screen.queryByText('Nem sikerült betölteni a rangot.')).toBeNull()
  expect(screen.getByText('Nincs ilyen rang.')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Vissza a rangok listájához' })).toBeTruthy()
  focusManager.setFocused(undefined)
})

it('an abandoned % edit leaves the stored rank unchanged (Elvetés stays off)', async () => {
  renderPage()

  await loaded()
  const percent = input('2. időtartam kedvezménye')
  fireEvent.focus(percent)
  fireEvent.change(percent, { target: { value: '1' } })
  expect(input('2. időtartam ára rúnában').value).toBe('1485')
  fireEvent.change(percent, { target: { value: '' } })
  fireEvent.blur(percent)

  expect(input('2. időtartam ára rúnában').value).toBe('1300')
  expect(percent.value).toBe('13')
  await waitFor(() => expect(isOff(screen.getByRole('button', { name: 'Elvetés' }))).toBe(true))
})

describe('image removal undo', () => {
  const BYTES = new Uint8Array([71, 73, 70, 56, 57, 97, 1])
  const imageAnswer = (type = 'image/gif') => ({
    ok: true,
    headers: new Headers({ 'content-type': type }),
    blob: async () => new Blob([BYTES]),
  })
  const removeGif = () => fireEvent.click(screen.getByRole('button', { name: 'Eltávolítás: GIF' }))
  const withoutGif = { 'DELETE /management/ranks/archmage/gif': () => ok({ ...ARCHMAGE, gif_url: null }) }
  /** The toast call that carries the Visszavonás action (sonner's own button is not rendered under the mocked toast). */
  const undoAction = () => {
    const call = toastMock.success.mock.calls.find(([text]) => text === 'GIF eltávolítva.')
    return call?.[1]?.action as { label: string; onClick: () => void } | undefined
  }

  afterEach(() => vi.unstubAllGlobals())

  it('removing the GIF toasts "GIF eltávolítva." with a "Visszavonás" action', async () => {
    const fetchMock = vi.fn(async () => imageAnswer())
    vi.stubGlobal('fetch', fetchMock)
    const calls = renderPage(withoutGif)

    await loaded()
    removeGif()

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('GIF eltávolítva.', expect.anything()))
    expect(fetchMock).toHaveBeenCalledWith('/storage/ranks/archmage.gif', expect.anything())
    expect(calls).toContain('DELETE /management/ranks/archmage/gif')
    expect(undoAction()?.label).toBe('Visszavonás')
  })

  it('Visszavonás uploads the removed GIF again', async () => {
    vi.stubGlobal('fetch', async () => imageAnswer())
    let sent: FormData | undefined
    const calls = renderPage({
      ...withoutGif,
      'POST /management/ranks/archmage/gif': (config) => {
        sent = config.data as FormData
        return ok(ARCHMAGE)
      },
    })

    await loaded()
    removeGif()
    await waitFor(() => expect(undoAction()).toBeTruthy())
    await act(async () => undoAction()?.onClick())

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('GIF visszaállítva.'))
    expect(calls).toContain('POST /management/ranks/archmage/gif')
    const file = sent?.get('gif') as File
    expect(file).toBeInstanceOf(File)
    expect(file.type).toBe('image/gif')
    expect(file.size).toBe(BYTES.length)
  })

  it('when the image cannot be read first, the removal still happens without an undo', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('network down')
    })
    const calls = renderPage(withoutGif)

    await loaded()
    removeGif()

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('GIF eltávolítva.'))
    expect(calls).toContain('DELETE /management/ranks/archmage/gif')
    expect(toastMock.success.mock.calls[0]).toHaveLength(1)
  })

  it("a 200 that is not an image (the SPA's index.html) gives no undo", async () => {
    vi.stubGlobal('fetch', async () => imageAnswer('text/html'))
    const calls = renderPage(withoutGif)

    await loaded()
    removeGif()

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('GIF eltávolítva.'))
    expect(calls).toContain('DELETE /management/ranks/archmage/gif')
    expect(toastMock.success.mock.calls[0]).toHaveLength(1)
  })

  it('the undo toast stays 10 s and has an id', async () => {
    vi.stubGlobal('fetch', async () => imageAnswer())
    renderPage(withoutGif)

    await loaded()
    removeGif()

    await waitFor(() => expect(undoAction()).toBeTruthy())
    const options = toastMock.success.mock.calls.find(([text]) => text === 'GIF eltávolítva.')?.[1]
    expect(options.duration).toBe(10_000)
    expect(typeof options.id).toBe('string')
  })

  it('a new write on the tile withdraws the undo offer', async () => {
    vi.stubGlobal('fetch', async () => imageAnswer())
    renderPage({ ...withoutGif, 'POST /management/ranks/archmage/gif': () => ok(ARCHMAGE) })

    await loaded()
    removeGif()
    await waitFor(() => expect(undoAction()).toBeTruthy())
    const id = toastMock.success.mock.calls.find(([text]) => text === 'GIF eltávolítva.')?.[1].id
    expect(toastMock.dismiss).not.toHaveBeenCalled()

    pick('GIF fájl', gif())

    await waitFor(() => expect(toastMock.dismiss).toHaveBeenCalledWith(id))
  })

  it('leaving the page withdraws the undo offer', async () => {
    vi.stubGlobal('fetch', async () => imageAnswer())
    renderPage(withoutGif)

    await loaded()
    removeGif()
    await waitFor(() => expect(undoAction()).toBeTruthy())
    const id = toastMock.success.mock.calls.find(([text]) => text === 'GIF eltávolítva.')?.[1].id

    cleanup()

    expect(toastMock.dismiss).toHaveBeenCalledWith(id)
  })

  it('undo on a rank deleted meanwhile goes back to the list', async () => {
    vi.stubGlobal('fetch', async () => imageAnswer())
    renderPage({ ...withoutGif, 'POST /management/ranks/archmage/gif': () => gone })

    await loaded()
    removeGif()
    await waitFor(() => expect(undoAction()).toBeTruthy())
    await act(async () => undoAction()?.onClick())

    expect(await screen.findByRole('heading', { name: 'Rangok listája' })).toBeTruthy()
    expect(toastMock.error).toHaveBeenCalledWith('A rang már nem létezik.', expect.anything())
  })

  it('the Képek card says images save at once', async () => {
    renderPage()

    await loaded()
    expect(screen.getByText('A képek azonnal mentődnek, a Mentés gombtól függetlenül.')).toBeTruthy()
  })
})

describe('Markdown preview beside the text', () => {
  it('Előnézet hides the textarea and renders the typed Markdown; Szöveg brings the text back', async () => {
    renderPage()
    await loaded()

    fireEvent.change(input('Leírás'), { target: { value: '# Fejléc\n- Repülés' } })
    fireEvent.click(radio('Előnézet'))

    expect(input('Leírás').hidden).toBe(true)
    expect(await screen.findByRole('heading', { name: 'Fejléc' })).toBeTruthy()
    expect(screen.getByText('Repülés')).toBeTruthy()

    fireEvent.click(radio('Szöveg'))
    expect(input('Leírás').hidden).toBe(false)
    expect(input('Leírás').value).toBe('# Fejléc\n- Repülés')
    expect(screen.queryByRole('heading', { name: 'Fejléc' })).toBeNull()
  })

  it('says so when there is no text yet', async () => {
    renderPage()
    await loaded()

    fireEvent.change(input('Leírás'), { target: { value: '' } })
    fireEvent.click(radio('Előnézet'))

    expect(screen.getByText('Nincs még leírás.')).toBeTruthy()
  })
})

describe('Mentés from the details preview', () => {
  it('with empty details goes back to Szöveg and focuses Leírás', async () => {
    renderPage()
    await loaded()

    fireEvent.change(input('Leírás'), { target: { value: '' } })
    fireEvent.click(radio('Előnézet'))
    expect(input('Leírás').hidden).toBe(true)
    fireEvent.click(saveButton())

    await waitFor(() => expect(input('Leírás').hidden).toBe(false))
    await waitFor(() => expect(document.activeElement).toBe(input('Leírás')))
  })

  it('with valid details sends the typed details', async () => {
    let body: { details?: string } = {}
    renderPage({
      'PUT /management/ranks/archmage': (config) => {
        body = JSON.parse(config.data as string)
        return ok({ ...ARCHMAGE, details: '# Új' })
      },
    })
    await loaded()

    fireEvent.change(input('Leírás'), { target: { value: '# Új' } })
    fireEvent.click(radio('Előnézet'))
    fireEvent.click(saveButton())

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
    expect(body.details).toBe('# Új')
  })
})

describe('unsaved changes status', () => {
  it('shows "Nem mentett változások" after an edit and drops it on Elvetés', async () => {
    renderPage()
    const name = await loaded()
    // The live region is always mounted; only its content comes and goes.
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('')

    fireEvent.change(name, { target: { value: 'Valami más' } })
    await waitFor(() => expect(status.textContent).toBe('Nem mentett változások'))
    expect(screen.getByRole('status')).toBe(status)

    fireEvent.click(screen.getByRole('button', { name: 'Elvetés' }))
    await waitFor(() => expect(status.textContent).toBe(''))
  })

  it('is gone after a successful save', async () => {
    renderPage({ 'PUT /management/ranks/archmage': () => ok({ ...ARCHMAGE, name: 'Archmage II' }) })

    fireEvent.change(await loaded(), { target: { value: 'Archmage II' } })
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Nem mentett változások'))
    fireEvent.click(saveButton())

    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith('Rang elmentve.'))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(''))
  })
})
