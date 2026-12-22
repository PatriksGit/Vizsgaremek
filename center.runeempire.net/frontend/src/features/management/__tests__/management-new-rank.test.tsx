/**
 * The create page (Rangok tool, 2026-11-30): the form with an editable group, the optional GIF and prefix picked
 * before one multipart POST, the refusals that keep the picked files, and the way to the new page; the colour choice
 * and the preview (the 2026-12-01 Management redesign; a popup since the 2026-12-03 restyle, when
 * the GIF became optional and Elvetés the way back to the list).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { MANAGEMENT_PAGES } from '@/config/nav'
import { ManagementNewRankPage } from '@/features/management/ranks/ManagementNewRankPage'
import { installFakeBackend, type Handler, type Reply } from '@/test/fakeBackend'
import { settle } from '@/test/settle'
import { toastMock } from '@/test/toastMock'

// jsdom has no canvas: only the canvas half of the trim is faked, the pure trimTransparent stays real.
const trimMock = vi.hoisted(() => vi.fn())
vi.mock('@/features/management/ranks/trimTransparent', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/management/ranks/trimTransparent')>()),
  trimmedPng: trimMock,
}))

const createUrl = vi.fn((file: Blob) => `blob:preview-${(file as File).name}`)
const revokeUrl = vi.fn()
beforeAll(() => {
  URL.createObjectURL = createUrl as unknown as typeof URL.createObjectURL
  URL.revokeObjectURL = revokeUrl
})
afterEach(() => {
  cleanup()
  trimMock.mockReset()
})

const ACCOUNT = {
  uuid: '00000000-0000-0000-0000-000000000042',
  username: 'tester',
  display_name: 'Tester',
  email: null,
  two_factor_enabled: false,
  can_manage: true,
  registered_at: null,
}
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

const created = (group: string): Reply => ({
  status: 201,
  data: {
    data: {
      group,
      name: 'Vip',
      details: 'Repülés',
      gif_url: '/storage/ranks/x.gif',
      prefix_url: null,
      prices: [
        { days: 30, runes: 500 },
        { days: 90, runes: 1300 },
      ],
      season_ends_at: null,
      color: null,
      weight: null,
      season_ends_on: null,
      own_color: null,
      luckperms_color: null,
      holders: 0,
    },
  },
})

function Where() {
  const location = useLocation()
  return <p>{`at ${location.pathname}`}</p>
}

function renderPage(post: Handler) {
  const calls = installFakeBackend({ 'POST /management/ranks': post })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['account'], ACCOUNT)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/management/gazdasag/uj-rang']}>
        {/* The frame's menu, so a test can leave the page while a request is on its way. */}
        <Link to="/management/naplo">Ugrás a Naplóra</Link>
        <Routes>
          <Route path="management/gazdasag/uj-rang" element={<ManagementNewRankPage />} />
          <Route path="management/gazdasag/rangok/:group" element={<Where />} />
          <Route path="management/gazdasag" element={<h1>Rangok listája</h1>} />
          <Route path="management/naplo" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return calls
}

const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement
const type = (label: string, value: string) => fireEvent.change(input(label), { target: { value } })
const gif = () => new File([new Uint8Array(1024)], 'banner.gif', { type: 'image/gif' })
const png = () => new File([new Uint8Array([...PNG_SIGNATURE, 0, 0, 0, 13])], 'prefix.png', { type: 'image/png' })
const pick = (label: string, file: File) => fireEvent.change(input(label), { target: { files: [file] } })
const submit = () => fireEvent.click(screen.getByRole('button', { name: /^Létrehozás/ }))

function fillText(group = 'vip') {
  type('Név', 'Vip')
  type('LuckPerms csoport', group)
  type('1. időtartam ára rúnában', '500')
  type('2. időtartam ára rúnában', '1300')
  type('Leírás', 'Repülés')
}

it('creates the rank and opens its page', async () => {
  let body: FormData | undefined
  renderPage((config) => {
    body = config.data as FormData
    return created('vip+.x')
  })
  expect(screen.getByText('A LuckPerms csoport neve, ahogy a játékban van. Később nem módosítható.')).toBeTruthy()
  expect(input('LuckPerms csoport').readOnly).toBe(false)
  // The create page sends the images with the form: no "saved at once" line.
  expect(screen.queryByText('A képek azonnal mentődnek, a Mentés gombtól függetlenül.')).toBeNull()

  fillText('vip+.x')
  const picked = gif()
  const prefix = png()
  trimMock.mockResolvedValue(prefix)
  pick('GIF fájl', picked)
  pick('Prefix kép fájl', prefix)
  expect(await screen.findByText('banner.gif')).toBeTruthy()
  expect(await screen.findByText('prefix.png')).toBeTruthy()
  submit()

  expect(await screen.findByText('at /management/gazdasag/rangok/vip%2B.x')).toBeTruthy()
  expect(body?.get('group')).toBe('vip+.x')
  expect(body?.get('name')).toBe('Vip')
  expect(body?.get('details')).toBe('Repülés')
  expect(body?.get('prices[0][days]')).toBe('30')
  expect(body?.get('prices[0][runes]')).toBe('500')
  expect(body?.get('prices[1][days]')).toBe('90')
  expect(body?.get('prices[1][runes]')).toBe('1300')
  expect(body?.has('price_30')).toBe(false)
  expect(body?.get('season_ends_on')).toBe('')
  expect(body?.get('color')).toBe('')
  expect((body?.get('gif') as File).name).toBe('banner.gif')
  expect((body?.get('prefix') as File).name).toBe('prefix.png')
  expect(toastMock.success).toHaveBeenCalledWith('Rang létrehozva.')
})

it('a rank can be created without a GIF', async () => {
  let body: FormData | undefined
  renderPage((config) => {
    body = config.data as FormData
    return created('vip')
  })
  fillText()
  // Nothing picked: the tile offers the pick, and nothing asks for it (a rank may have no GIF, owner 2026-12-03).
  const tile = screen.getByRole('button', { name: 'GIF kiválasztása' })
  expect(tile).toBeTruthy()
  // The name is the aria-label, not the visible text (below md that reads "Kiválasztás").
  expect(tile.getAttribute('aria-label')).toBe('GIF kiválasztása')
  submit()

  expect(await screen.findByText('at /management/gazdasag/rangok/vip')).toBeTruthy()
  expect(body?.has('gif')).toBe(false)
  expect(body?.has('prefix')).toBe(false)
  expect(screen.queryByText('Válassz egy GIF-et.')).toBeNull()
})

it('on the create page Eltávolítás clears the picked file', async () => {
  let body: FormData | undefined
  trimMock.mockResolvedValue(png())
  renderPage((config) => {
    body = config.data as FormData
    return created('vip')
  })
  fillText()
  pick('GIF fájl', gif())
  pick('Prefix kép fájl', png())
  await screen.findByText('banner.gif')
  await screen.findByText('prefix.png')
  const gifTile = screen.getByRole('region', { name: 'GIF' })
  // A filled tile shows the picked image under the typed name, and is the replace target.
  expect(within(gifTile).getByRole('img', { name: 'Vip GIF' }).getAttribute('src')).toBe('blob:preview-banner.gif')
  expect(within(gifTile).getByRole('button', { name: 'Csere: GIF' })).toBeTruthy()

  fireEvent.click(within(gifTile).getByRole('button', { name: 'Eltávolítás: GIF' }))
  expect(await within(gifTile).findByRole('button', { name: 'GIF kiválasztása' })).toBeTruthy()
  expect(within(gifTile).queryByRole('img')).toBeNull()
  expect(screen.queryByText('banner.gif')).toBeNull()
  expect(revokeUrl).toHaveBeenCalledWith('blob:preview-banner.gif')
  // The prefix stays picked.
  expect(screen.getByText('prefix.png')).toBeTruthy()
  submit()

  await screen.findByText('at /management/gazdasag/rangok/vip')
  expect(body?.has('gif')).toBe(false)
  expect((body?.get('prefix') as File).name).toBe('prefix.png')
})

it('a slow prefix check cannot bring back a pick Eltávolítás cleared', async () => {
  let finish: (file: File) => void = () => {}
  trimMock.mockImplementation(() => new Promise<File>((resolve) => (finish = resolve)))
  renderPage(() => created('vip'))
  pick('Prefix kép fájl', png())
  // A first pick is in, then a second one is still being checked when the X clears the tile.
  await waitFor(() => expect(trimMock).toHaveBeenCalledTimes(1))
  await act(async () => finish(png()))
  await screen.findByText('prefix.png')
  pick('Prefix kép fájl', png())
  await waitFor(() => expect(trimMock).toHaveBeenCalledTimes(2))
  fireEvent.click(screen.getByRole('button', { name: 'Eltávolítás: prefix kép' }))
  await act(async () => finish(png()))
  await settle(20)

  expect(screen.queryByText('prefix.png')).toBeNull()
  expect(screen.getByRole('button', { name: 'Prefix kép kiválasztása' })).toBeTruthy()
})

it('a refused group shows the backend reason and the next try sends the same files', async () => {
  const bodies: FormData[] = []
  let first = true
  renderPage((config) => {
    bodies.push(config.data as FormData)
    if (!first) return created('vip')
    first = false
    return { status: 422, data: { message: 'x', errors: { group: ['Ez a csoport staff-jogot ad, nem adható el.'] } } }
  })
  fillText()
  trimMock.mockResolvedValue(png())
  pick('GIF fájl', gif())
  pick('Prefix kép fájl', png())
  await screen.findByText('prefix.png')
  submit()

  expect(await screen.findByText('Ez a csoport staff-jogot ad, nem adható el.')).toBeTruthy()
  expect(input('Név').value).toBe('Vip')
  submit()

  expect(await screen.findByText('at /management/gazdasag/rangok/vip')).toBeTruthy()
  expect((bodies[1].get('gif') as File).name).toBe('banner.gif')
  expect((bodies[1].get('prefix') as File).name).toBe('prefix.png')
})

it('a refused GIF shows under its picker, not in a toast too', async () => {
  renderPage(() => ({ status: 422, data: { message: 'A GIF hibás.', errors: { gif: ['A GIF nem olvasható.'] } } }))
  fillText()
  pick('GIF fájl', gif())
  await screen.findByText('banner.gif')
  submit()

  const picker = screen.getByRole('region', { name: 'GIF' })
  expect(await within(picker).findByText('A GIF nem olvasható.')).toBeTruthy()
  expect(screen.getAllByText('A GIF nem olvasható.')).toHaveLength(1)
  expect(toastMock.error).not.toHaveBeenCalled()
  expect(screen.getByText('banner.gif')).toBeTruthy()
})

it('a refused prefix shows under its picker, not in a toast too', async () => {
  trimMock.mockResolvedValue(png())
  renderPage(() => ({ status: 422, data: { message: 'A prefix hibás.', errors: { prefix: ['A prefix nem olvasható.'] } } }))
  fillText()
  pick('GIF fájl', gif())
  pick('Prefix kép fájl', png())
  await screen.findByText('prefix.png')
  submit()

  const picker = screen.getByRole('region', { name: 'Prefix kép' })
  expect(await within(picker).findByText('A prefix nem olvasható.')).toBeTruthy()
  expect(screen.getAllByText('A prefix nem olvasható.')).toHaveLength(1)
  expect(toastMock.error).not.toHaveBeenCalled()
  expect(screen.getByText('prefix.png')).toBeTruthy()
})

it('an unreadable LuckPerms shows its message', async () => {
  renderPage(() => ({ status: 503, data: { message: 'A LuckPerms most nem érhető el.', code: 'ranks.luckperms_unavailable' } }))
  fillText()
  pick('GIF fájl', gif())
  await screen.findByText('banner.gif')
  submit()

  await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith('A LuckPerms most nem érhető el.', expect.anything()))
  expect(screen.getByText('banner.gif')).toBeTruthy()
  expect(input('Név').value).toBe('Vip')
})

it('the prefix is optional and trimmed', async () => {
  let body: FormData | undefined
  renderPage((config) => {
    body = config.data as FormData
    return created('vip')
  })
  fillText()
  pick('GIF fájl', gif())
  await screen.findByText('banner.gif')
  submit()
  await screen.findByText('at /management/gazdasag/rangok/vip')
  expect(body?.has('prefix')).toBe(false)

  cleanup()
  const trimmed = new File([new Uint8Array([...PNG_SIGNATURE, 1])], 'trimmed.png', { type: 'image/png' })
  trimMock.mockResolvedValue(trimmed)
  renderPage((config) => {
    body = config.data as FormData
    return created('vip')
  })
  fillText()
  pick('GIF fájl', gif())
  pick('Prefix kép fájl', png())
  await screen.findByText('trimmed.png')
  submit()
  await screen.findByText('at /management/gazdasag/rangok/vip')
  expect((body?.get('prefix') as File).name).toBe('trimmed.png')
})

it('revokes a replaced preview and the last ones on unmount', async () => {
  renderPage(() => created('vip'))
  pick('GIF fájl', gif())
  await screen.findByText('banner.gif')
  pick('GIF fájl', new File([new Uint8Array(8)], 'second.gif', { type: 'image/gif' }))
  await screen.findByText('second.gif')
  expect(revokeUrl).toHaveBeenCalledWith('blob:preview-banner.gif')

  cleanup()
  expect(revokeUrl).toHaveBeenCalledWith('blob:preview-second.gif')
})

it('a double click creates once', async () => {
  let posts = 0
  renderPage(() => {
    posts += 1
    return new Promise<Reply>(() => {})
  })
  fillText()
  pick('GIF fájl', gif())
  await screen.findByText('banner.gif')
  const form = screen.getByRole('button', { name: /^Létrehozás/ }).closest('form')!
  // Two submits before any render: only the ref lock can stop the second.
  fireEvent.submit(form)
  fireEvent.submit(form)
  // Validation is async: give a second submit every chance to get through.
  await settle(50)
  fireEvent.submit(form)
  await settle(50)

  expect(posts).toBe(1)
})

/** The preview is a popup now (2026-12-03 restyle): "Előnézet" in the bottom bar opens it. */
async function openPreview() {
  fireEvent.click(screen.getByRole('button', { name: 'Előnézet' }))
  return screen.findByRole('dialog', { name: 'Előnézet' })
}
/** The modal popup hides the page from the role queries, so a test closes it before it picks on. */
async function closePreview() {
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Előnézet' })).getByRole('button', { name: 'Bezárás' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

it('the create form sends the colour', async () => {
  const bodies: FormData[] = []
  const post: Handler = (config) => {
    bodies.push(config.data as FormData)
    return created('vip')
  }
  renderPage(post)
  // No rank yet, so no LuckPerms hex to name: the first choice reads just "LuckPerms színe", and it is the start.
  expect((screen.getByRole('radio', { name: 'LuckPerms színe' }) as HTMLInputElement).checked).toBe(true)
  fillText()
  fireEvent.click(screen.getByRole('radio', { name: 'Saját szín' }))
  type('Saját szín hex kódja', '#aabbcc')
  pick('GIF fájl', gif())
  await screen.findByText('banner.gif')
  submit()
  await screen.findByText('at /management/gazdasag/rangok/vip')
  expect(bodies[0].get('color')).toBe('#AABBCC')

  cleanup()
  renderPage(post)
  fillText()
  // A colour typed and then left for LuckPerms' own is not sent.
  fireEvent.click(screen.getByRole('radio', { name: 'Saját szín' }))
  type('Saját szín hex kódja', '#aabbcc')
  fireEvent.click(screen.getByRole('radio', { name: 'LuckPerms színe' }))
  pick('GIF fájl', gif())
  await screen.findByText('banner.gif')
  submit()
  await screen.findByText('at /management/gazdasag/rangok/vip')
  expect(bodies[1].get('color')).toBe('')
})

it('the preview shows the picked GIF and prefix', async () => {
  trimMock.mockResolvedValue(png())
  renderPage(() => created('vip'))
  type('Név', 'Vip')
  // Nothing picked yet: the banner strip stays empty.
  expect(within(await openPreview()).queryByRole('img', { name: 'Vip rang animációja' })).toBeNull()
  await closePreview()

  pick('GIF fájl', gif())
  pick('Prefix kép fájl', png())
  await screen.findByText('prefix.png')

  const dialog = await openPreview()
  expect(within(dialog).getByRole('img', { name: 'Vip rang animációja' }).getAttribute('src')).toBe('blob:preview-banner.gif')
  expect(within(dialog).getByRole('img', { name: 'Vip' }).getAttribute('src')).toBe('blob:preview-prefix.png')
  // In LuckPerms mode without a rank the preview wears the site gold.
  expect(within(dialog).getByRole('article').style.getPropertyValue('--c')).toBe('var(--primary)')
})

it('a late answer does not navigate after the manager left', async () => {
  let release: (reply: Reply) => void = () => {}
  renderPage(() => new Promise<Reply>((resolve) => (release = resolve)))
  fillText()
  pick('GIF fájl', gif())
  await screen.findByText('banner.gif')
  submit()
  await screen.findByRole('button', { name: 'Létrehozás…' })

  fireEvent.click(screen.getByRole('link', { name: 'Ugrás a Naplóra' }))
  expect(await screen.findByText('at /management/naplo')).toBeTruthy()
  await act(async () => release(created('vip')))
  await settle(50)

  // The rank was made (the toast says so), but the manager stays where they went.
  expect(toastMock.success).toHaveBeenCalledWith('Rang létrehozva.')
  expect(screen.getByText(/^at /).textContent).toBe('at /management/naplo')
})

it('Elvetés on the create page leads back to the list', async () => {
  const calls = renderPage(() => created('vip'))

  expect(screen.getByRole('heading', { level: 1, name: 'Új rang' })).toBeTruthy()
  // The header's "← Gazdaság" (owner 2026-12-04, the "vékony fejléc") and Elvetés both lead back; Elvetés sends nothing.
  expect(screen.getByRole('link', { name: 'Gazdaság' }).getAttribute('href')).toBe(MANAGEMENT_PAGES.economy)
  fillText()
  const discard = screen.getByRole('link', { name: 'Elvetés' })
  expect(discard.getAttribute('href')).toBe(MANAGEMENT_PAGES.economy)
  fireEvent.click(discard)

  expect(await screen.findByRole('heading', { name: 'Rangok listája' })).toBeTruthy()
  expect(calls).not.toContain('POST /management/ranks')
})

// The price rows (2026-12-04 rank durations): 1 to 4 durations, a % helper on every row but the shortest.

const addDuration = () => fireEvent.click(screen.getByRole('button', { name: 'Időtartam' }))

it('the new rank form starts with 30 and 90 days', () => {
  renderPage(() => created('vip'))

  expect(input('1. időtartam napja').value).toBe('30')
  expect(input('1. időtartam ára rúnában').value).toBe('')
  expect(input('2. időtartam napja').value).toBe('90')
  expect(input('2. időtartam ára rúnában').value).toBe('')
  expect(screen.queryByLabelText('3. időtartam napja')).toBeNull()
})

it('adding a duration stops at four', () => {
  renderPage(() => created('vip'))

  addDuration()
  expect(input('3. időtartam napja').value).toBe('')
  expect(input('3. időtartam ára rúnában').value).toBe('')
  addDuration()
  expect(input('4. időtartam napja')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Időtartam' })).toBeNull()
})

it('a row is removed, never the last one', () => {
  renderPage(() => created('vip'))

  type('2. időtartam ára rúnában', '1300')
  fireEvent.click(screen.getByRole('button', { name: '1. időtartam törlése' }))
  // The 90-day row moved up to first place, its price with it.
  expect(input('1. időtartam napja').value).toBe('90')
  expect(input('1. időtartam ára rúnában').value).toBe('1300')
  expect(screen.queryByLabelText('2. időtartam napja')).toBeNull()
  expect(screen.queryByRole('button', { name: '1. időtartam törlése' })).toBeNull()
  // Adding a row brings the remove buttons back.
  addDuration()
  expect(screen.getByRole('button', { name: '1. időtartam törlése' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '2. időtartam törlése' })).toBeTruthy()
})

it('typing 13 % on the 90-day row fills 2610', () => {
  renderPage(() => created('vip'))

  type('1. időtartam ára rúnában', '1000')
  type('2. időtartam kedvezménye', '13')
  // 1000 / 30 a day, 90 days, 13% off.
  expect(input('2. időtartam ára rúnában').value).toBe('2610')
  expect(input('2. időtartam kedvezménye').value).toBe('13')
})

it('typing a price shows the real percent', () => {
  renderPage(() => created('vip'))

  // The % field waits for a whole shortest price.
  expect(input('2. időtartam kedvezménye').disabled).toBe(true)
  type('1. időtartam ára rúnában', '1000')
  expect(input('2. időtartam kedvezménye').disabled).toBe(false)
  type('2. időtartam ára rúnában', '2600')
  expect(input('2. időtartam kedvezménye').value).toBe('13')
  // A typed percent gives way to the real one once the price is typed by hand.
  type('2. időtartam kedvezménye', '20')
  expect(input('2. időtartam ára rúnában').value).toBe('2400')
  type('2. időtartam ára rúnában', '2700')
  expect(input('2. időtartam kedvezménye').value).toBe('10')
  // Editing the shortest row clears the typed percents too.
  type('2. időtartam kedvezménye', '50')
  type('1. időtartam ára rúnában', '600')
  // 600 / 30 nap vs 1500 / 90 nap: 17% cheaper a day.
  expect(input('2. időtartam kedvezménye').value).toBe('17')
})

it('removing the shortest row shows the real percent against the new shortest one', () => {
  renderPage(() => created('vip'))
  type('1. időtartam ára rúnában', '1000')
  type('2. időtartam ára rúnában', '2610')
  fireEvent.click(screen.getByRole('button', { name: 'Időtartam' }))
  type('3. időtartam napja', '180')
  type('3. időtartam kedvezménye', '20')
  expect(input('3. időtartam ára rúnában').value).toBe('4800')

  fireEvent.click(screen.getByRole('button', { name: '1. időtartam törlése' }))
  // 2610 / 90 nap vs 4800 / 180 nap: 8% cheaper a day.
  expect(input('2. időtartam ára rúnában').value).toBe('4800')
  expect(input('2. időtartam kedvezménye').value).toBe('8')
})

it('the shortest row has no percent field', () => {
  renderPage(() => created('vip'))

  expect(screen.queryByLabelText('1. időtartam kedvezménye')).toBeNull()
  expect(input('2. időtartam kedvezménye')).toBeTruthy()
  // The shortest follows the typed days.
  type('2. időtartam napja', '7')
  expect(input('1. időtartam kedvezménye')).toBeTruthy()
  expect(screen.queryByLabelText('2. időtartam kedvezménye')).toBeNull()
})

it('99 % on a cheap rank gives 1 rune', () => {
  renderPage(() => created('vip'))

  type('1. időtartam ára rúnában', '10')
  type('2. időtartam kedvezménye', '99')
  // 10 / 30 * 90 * 0.01 rounds to 0: never under 1 rune.
  expect(input('2. időtartam ára rúnában').value).toBe('1')
})

it('a percent that is not a whole 0..99 changes no price', () => {
  renderPage(() => created('vip'))

  type('1. időtartam ára rúnában', '1000')
  type('2. időtartam ára rúnában', '2600')
  for (const typed of ['100', '1.5', 'x', '-1']) {
    type('2. időtartam kedvezménye', typed)
    expect(input('2. időtartam ára rúnában').value).toBe('2600')
  }
})

it('a backend error on prices.1.days shows under the second row', async () => {
  renderPage(() => ({
    status: 422,
    data: { message: 'Ez az időtartam már szerepel.', errors: { 'prices.1.days': ['Ez az időtartam már szerepel.'] } },
  }))
  fillText()
  submit()

  const row = screen.getByRole('group', { name: '2. időtartam' })
  expect(await within(row).findByText('Ez az időtartam már szerepel.')).toBeTruthy()
  // Once on the page: not repeated in another line.
  expect(screen.getAllByText('Ez az időtartam már szerepel.')).toHaveLength(1)
  expect(input('2. időtartam napja').getAttribute('aria-invalid')).toBe('true')
})

it('two rows of the same days are refused before sending, on the later row', async () => {
  const calls = renderPage(() => created('vip'))
  fillText()
  type('2. időtartam napja', '30')
  submit()

  const row = screen.getByRole('group', { name: '2. időtartam' })
  expect(await within(row).findByText('Ez az időtartam már szerepel.')).toBeTruthy()
  expect(within(screen.getByRole('group', { name: '1. időtartam' })).queryByText('Ez az időtartam már szerepel.')).toBeNull()
  expect(calls).not.toContain('POST /management/ranks')
})

it('a % field emptied while typing stays empty; left empty, the edit is abandoned', () => {
  renderPage(() => created('vip'))

  type('1. időtartam ára rúnában', '1000')
  type('2. időtartam ára rúnában', '2600')
  const percent = input('2. időtartam kedvezménye')
  fireEvent.focus(percent)
  expect(percent.value).toBe('13')
  // Deleted to type a new one: the real 13 does not come back under the caret.
  type('2. időtartam kedvezménye', '')
  expect(percent.value).toBe('')
  type('2. időtartam kedvezménye', '5')
  expect(input('2. időtartam ára rúnában').value).toBe('2850')
  type('2. időtartam kedvezménye', '')
  fireEvent.blur(percent)
  // Left empty: the price from before the focus, and its real saving.
  expect(input('2. időtartam ára rúnában').value).toBe('2600')
  expect(percent.value).toBe('13')
})

it('fixing the first of two same-days rows clears the line on the second', async () => {
  renderPage(() => created('vip'))
  fillText()
  type('2. időtartam napja', '30')
  submit()
  const second = screen.getByRole('group', { name: '2. időtartam' })
  expect(await within(second).findByText('Ez az időtartam már szerepel.')).toBeTruthy()

  type('1. időtartam napja', '7')
  await waitFor(() => expect(within(second).queryByText('Ez az időtartam már szerepel.')).toBeNull())
  expect(input('2. időtartam napja').getAttribute('aria-invalid')).toBeNull()
})

it('removing one of two same-days rows after a refused submit leaves no stale line', async () => {
  renderPage(() => created('vip'))
  fillText()
  type('2. időtartam napja', '30')
  submit()
  expect(await within(screen.getByRole('group', { name: '2. időtartam' })).findByText('Ez az időtartam már szerepel.')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '1. időtartam törlése' }))
  await waitFor(() => expect(screen.queryByText('Ez az időtartam már szerepel.')).toBeNull())
  expect(input('1. időtartam napja').getAttribute('aria-invalid')).toBeNull()
})

// An abandoned % edit. No user-event package here: the browser's sequence is
// replayed with fireEvent (focus, one change per keystroke, blur).

/** A stored-looking start: 30 nap 500, 90 nap 1300 (13%). */
function pricedRows() {
  type('1. időtartam ára rúnában', '500')
  type('2. időtartam ára rúnában', '1300')
}

it('two backspaces in the % field, then leaving it, put the price back', () => {
  renderPage(() => created('vip'))
  pricedRows()
  const percent = input('2. időtartam kedvezménye')
  fireEvent.focus(percent)
  expect(percent.value).toBe('13')

  type('2. időtartam kedvezménye', '1')
  // Meanwhile the price follows the typed 1%.
  expect(input('2. időtartam ára rúnában').value).toBe('1485')
  type('2. időtartam kedvezménye', '')
  fireEvent.blur(percent)

  expect(input('2. időtartam ára rúnában').value).toBe('1300')
  expect(percent.value).toBe('13')
})

it('a % that is not a number is dropped on leaving, the price unchanged', () => {
  renderPage(() => created('vip'))
  pricedRows()
  const percent = input('2. időtartam kedvezménye')
  for (const typed of ['x', '1.', '-1']) {
    fireEvent.focus(percent)
    type('2. időtartam kedvezménye', typed)
    expect(percent.value).toBe(typed)
    fireEvent.blur(percent)
    expect(input('2. időtartam ára rúnában').value).toBe('1300')
    expect(percent.value).toBe('13')
  }
})

it('a whole % typed and left keeps its price', () => {
  renderPage(() => created('vip'))
  pricedRows()
  const percent = input('2. időtartam kedvezménye')
  fireEvent.focus(percent)
  type('2. időtartam kedvezménye', '')
  type('2. időtartam kedvezménye', '2')
  type('2. időtartam kedvezménye', '20')
  fireEvent.blur(percent)

  // 500 / 30 a day, 90 days, 20% off.
  expect(input('2. időtartam ára rúnában').value).toBe('1200')
  expect(percent.value).toBe('20')
})

it('explains the discount under the rows and describes every % field with it, the disabled one too', () => {
  renderPage(() => created('vip'))
  addDuration()

  const hint = screen.getByText('A kedvezmény a legrövidebb időtartam napi árához képest számol.')
  expect(hint.id).not.toBe('')
  // Nothing is typed yet, so the % fields are disabled; the hint still describes them.
  expect(input('2. időtartam kedvezménye').disabled).toBe(true)
  for (const label of ['2. időtartam kedvezménye', '3. időtartam kedvezménye']) {
    expect(input(label).getAttribute('aria-describedby')).toBe(hint.id)
  }
  type('1. időtartam ára rúnában', '1000')
  expect(input('2. időtartam kedvezménye').disabled).toBe(false)
  expect(input('2. időtartam kedvezménye').getAttribute('aria-describedby')).toBe(hint.id)
})

it('shows a sample of the details as the placeholder only', () => {
  renderPage(() => created('vip'))

  const details = screen.getByLabelText('Leírás') as HTMLTextAreaElement
  expect(details.placeholder).toBe('# Mit kapsz?\n- Színes név a chatben\n- …')
  expect(details.value).toBe('')
})
