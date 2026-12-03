/**
 * The create page (Rangok tool, 2026-11-30): the form with an editable group, the required GIF and the optional
 * prefix picked before one multipart POST, the refusals that keep the picked files, and the way to the new page;
 * the colour choice and the live preview (Task 14 of the 2026-12-01 Management redesign).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { MANAGEMENT_PAGES } from '@/features/app/nav'
import { ManagementNewRankPage } from '@/features/management/ManagementNewRankPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Handler, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

// jsdom has no canvas: only the canvas half of the trim is faked, the pure trimTransparent stays real.
const trimMock = vi.hoisted(() => vi.fn())
vi.mock('../trimTransparent', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../trimTransparent')>()),
  trimmedPng: trimMock,
}))

const originalAdapter = http.defaults.adapter
const createUrl = vi.fn((file: Blob) => `blob:preview-${(file as File).name}`)
const revokeUrl = vi.fn()
beforeAll(() => {
  stubBrowserApis()
  URL.createObjectURL = createUrl as unknown as typeof URL.createObjectURL
  URL.revokeObjectURL = revokeUrl
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  trimMock.mockReset()
  http.defaults.adapter = originalAdapter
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
      <MemoryRouter initialEntries={['/management/uj-rang']}>
        {/* The frame's menu, so a test can leave the page while a request is on its way. */}
        <Link to="/management/naplo">Ugrás a Naplóra</Link>
        <Routes>
          <Route path="management/uj-rang" element={<ManagementNewRankPage />} />
          <Route path="management/rangok/:group" element={<Where />} />
          <Route path="management/rangok" element={<h1>Rangok listája</h1>} />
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
const fieldAlert = (text: string) => screen.findByText(text, { selector: '[role="alert"]' })
const submit = () => fireEvent.click(screen.getByRole('button', { name: /^Létrehozás/ }))

function fillText(group = 'vip') {
  type('Név', 'Vip')
  type('LuckPerms csoport', group)
  type('30 nap (rúna)', '500')
  type('90 nap (rúna)', '1300')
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

  fillText('vip+.x')
  const picked = gif()
  const prefix = png()
  trimMock.mockResolvedValue(prefix)
  pick('GIF fájl', picked)
  pick('Prefix kép fájl', prefix)
  expect(await screen.findByText('banner.gif')).toBeTruthy()
  expect(await screen.findByText('prefix.png')).toBeTruthy()
  submit()

  expect(await screen.findByText('at /management/rangok/vip%2B.x')).toBeTruthy()
  expect(body?.get('group')).toBe('vip+.x')
  expect(body?.get('name')).toBe('Vip')
  expect(body?.get('details')).toBe('Repülés')
  expect(body?.get('price_30')).toBe('500')
  expect(body?.get('price_90')).toBe('1300')
  expect(body?.get('season_ends_on')).toBe('')
  expect(body?.get('color')).toBe('')
  expect((body?.get('gif') as File).name).toBe('banner.gif')
  expect((body?.get('prefix') as File).name).toBe('prefix.png')
  expect(toastMock.success).toHaveBeenCalledWith('Rang létrehozva.')
})

it('a missing GIF is asked for without a request', async () => {
  const calls = renderPage(() => created('vip'))
  fillText()
  submit()

  expect(await fieldAlert('Válassz egy GIF-et.')).toBeTruthy()
  expect(calls).not.toContain('POST /management/ranks')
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

  expect(await screen.findByText('at /management/rangok/vip')).toBeTruthy()
  expect((bodies[1].get('gif') as File).name).toBe('banner.gif')
  expect((bodies[1].get('prefix') as File).name).toBe('prefix.png')
})

it('a refused GIF shows under its picker, not in the form error line', async () => {
  renderPage(() => ({ status: 422, data: { message: 'A GIF hibás.', errors: { gif: ['A GIF nem olvasható.'] } } }))
  fillText()
  pick('GIF fájl', gif())
  await screen.findByText('banner.gif')
  submit()

  const picker = screen.getByRole('region', { name: 'GIF' })
  expect(await within(picker).findByText('A GIF nem olvasható.')).toBeTruthy()
  // Once on the page: the form's own error line does not repeat it.
  expect(screen.getAllByText('A GIF nem olvasható.')).toHaveLength(1)
  expect(screen.queryByText('A GIF hibás.')).toBeNull()
  expect(screen.getByText('banner.gif')).toBeTruthy()
})

it('a refused prefix shows under its picker, not in the form error line', async () => {
  trimMock.mockResolvedValue(png())
  renderPage(() => ({ status: 422, data: { message: 'A prefix hibás.', errors: { prefix: ['A prefix nem olvasható.'] } } }))
  fillText()
  pick('GIF fájl', gif())
  pick('Prefix kép fájl', png())
  await screen.findByText('prefix.png')
  submit()

  const picker = screen.getByRole('region', { name: 'Prefix kép (nem kötelező)' })
  expect(await within(picker).findByText('A prefix nem olvasható.')).toBeTruthy()
  expect(screen.getAllByText('A prefix nem olvasható.')).toHaveLength(1)
  expect(screen.queryByText('A prefix hibás.')).toBeNull()
  expect(screen.getByText('prefix.png')).toBeTruthy()
})

it('an unreadable LuckPerms shows its message', async () => {
  renderPage(() => ({ status: 503, data: { message: 'A LuckPerms most nem érhető el.', code: 'ranks.luckperms_unavailable' } }))
  fillText()
  pick('GIF fájl', gif())
  await screen.findByText('banner.gif')
  submit()

  expect(await screen.findByText('A LuckPerms most nem érhető el.')).toBeTruthy()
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
  await screen.findByText('at /management/rangok/vip')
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
  await screen.findByText('at /management/rangok/vip')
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
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
  fireEvent.submit(form)
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))

  expect(posts).toBe(1)
})

const preview = () => screen.getByRole('region', { name: 'Előnézet' })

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
  type('Színkód', '#aabbcc')
  pick('GIF fájl', gif())
  await screen.findByText('banner.gif')
  submit()
  await screen.findByText('at /management/rangok/vip')
  expect(bodies[0].get('color')).toBe('#AABBCC')

  cleanup()
  renderPage(post)
  fillText()
  // A colour typed and then left for LuckPerms' own is not sent.
  fireEvent.click(screen.getByRole('radio', { name: 'Saját szín' }))
  type('Színkód', '#aabbcc')
  fireEvent.click(screen.getByRole('radio', { name: 'LuckPerms színe' }))
  pick('GIF fájl', gif())
  await screen.findByText('banner.gif')
  submit()
  await screen.findByText('at /management/rangok/vip')
  expect(bodies[1].get('color')).toBe('')
})

it('the preview shows the picked GIF and prefix', async () => {
  trimMock.mockResolvedValue(png())
  renderPage(() => created('vip'))
  type('Név', 'Vip')
  // Nothing picked yet: the banner strip stays empty.
  expect(within(preview()).queryByRole('img', { name: 'Vip rang animációja' })).toBeNull()

  pick('GIF fájl', gif())
  pick('Prefix kép fájl', png())
  await screen.findByText('prefix.png')

  expect(within(preview()).getByRole('img', { name: 'Vip rang animációja' }).getAttribute('src')).toBe('blob:preview-banner.gif')
  expect(within(preview()).getByRole('img', { name: 'Vip' }).getAttribute('src')).toBe('blob:preview-prefix.png')
  // In LuckPerms mode without a rank the preview wears the site gold.
  expect(within(preview()).getByRole('article').style.getPropertyValue('--c')).toBe('var(--primary)')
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
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)))

  // The rank was made (the toast says so), but the manager stays where they went.
  expect(toastMock.success).toHaveBeenCalledWith('Rang létrehozva.')
  expect(screen.getByText(/^at /).textContent).toBe('at /management/naplo')
})

it('the page has its title and the way back to the list', () => {
  renderPage(() => created('vip'))

  expect(screen.getByRole('heading', { level: 1, name: 'Új rang' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Vissza a rangokhoz' }).getAttribute('href')).toBe(MANAGEMENT_PAGES.ranks)
})
