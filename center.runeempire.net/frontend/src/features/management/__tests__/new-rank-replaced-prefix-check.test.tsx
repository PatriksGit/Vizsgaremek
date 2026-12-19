/**
 * Regression test from the frontend review of 2026-12-04 (A2-1 path 2); the bug it guards against:
 * a prefix is already picked; the manager picks a REPLACEMENT and presses "Létrehozás" while it is still
 * being checked: the rank is created with the OLD prefix.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ManagementNewRankPage } from '@/features/management/ManagementNewRankPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), dismiss: vi.fn() }))
vi.mock('sonner', async (importOriginal) => ({ ...(await importOriginal<typeof import('sonner')>()), toast: toastMock }))

const trimMock = vi.hoisted(() => vi.fn())
vi.mock('../trimTransparent', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../trimTransparent')>()),
  trimmedPng: trimMock,
}))

const originalAdapter = http.defaults.adapter
beforeAll(() => {
  stubBrowserApis()
  URL.createObjectURL = vi.fn((file: Blob) => `blob:${(file as File).name}`) as unknown as typeof URL.createObjectURL
  URL.revokeObjectURL = vi.fn()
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
const created: Reply = {
  status: 201,
  data: {
    data: {
      group: 'vip',
      name: 'Vip',
      details: 'Repülés',
      gif_url: null,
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
}

function Where() {
  return <p>{`at ${useLocation().pathname}`}</p>
}

function renderPage() {
  const bodies: FormData[] = []
  installFakeBackend({
    'POST /management/ranks': (config) => {
      bodies.push(config.data as FormData)
      return created
    },
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['account'], ACCOUNT)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/management/gazdasag/uj-rang']}>
        <Routes>
          <Route path="management/gazdasag/uj-rang" element={<ManagementNewRankPage />} />
          <Route path="management/gazdasag/rangok/:group" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return bodies
}

const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement
const type = (label: string, value: string) => fireEvent.change(input(label), { target: { value } })

function fillText() {
  type('Név', 'Vip')
  type('LuckPerms csoport', 'vip')
  type('1. időtartam ára rúnában', '500')
  type('2. időtartam ára rúnában', '1300')
  type('Leírás', 'Repülés')
}

const prefixFile = (name = 'prefix.png') => new File([new Uint8Array([...PNG_SIGNATURE, 0, 0, 0, 13])], name, { type: 'image/png' })

it('repro: a replacement prefix still being checked is not created with the old one', async () => {
  const bodies = renderPage()
  fillText()
  const first = prefixFile('old.png')
  trimMock.mockResolvedValueOnce(first)
  fireEvent.change(input('Prefix kép fájl'), { target: { files: [first] } })
  expect(await screen.findByText('old.png')).toBeTruthy()

  // The replacement's trim is still working when the manager presses Létrehozás.
  const second = prefixFile('new.png')
  let finishTrim: (file: File) => void = () => {}
  trimMock.mockReturnValueOnce(new Promise<File>((resolve) => (finishTrim = resolve)))
  fireEvent.change(input('Prefix kép fájl'), { target: { files: [second] } })
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  expect(trimMock).toHaveBeenCalledTimes(2)

  fireEvent.click(screen.getByRole('button', { name: /^Létrehozás/ }))
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  await act(async () => finishTrim(second))
  // A page that held the press back is pressed again once the check is done.
  if (bodies.length === 0) fireEvent.click(screen.getByRole('button', { name: /^Létrehozás/ }))
  expect(await screen.findByText('at /management/gazdasag/rangok/vip')).toBeTruthy()

  expect(bodies).toHaveLength(1)
  // The harm: the rank got the prefix the manager had just replaced.
  expect((bodies[0].get('prefix') as File | null)?.name).toBe('new.png')
})

it('control: the same path without the trigger', async () => {
  const bodies = renderPage()
  fillText()
  const first = prefixFile('old.png')
  const second = prefixFile('new.png')
  trimMock.mockResolvedValueOnce(first).mockResolvedValueOnce(second)
  fireEvent.change(input('Prefix kép fájl'), { target: { files: [first] } })
  expect(await screen.findByText('old.png')).toBeTruthy()
  fireEvent.change(input('Prefix kép fájl'), { target: { files: [second] } })
  expect(await screen.findByText('new.png')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: /^Létrehozás/ }))
  expect(await screen.findByText('at /management/gazdasag/rangok/vip')).toBeTruthy()
  expect(bodies).toHaveLength(1)
  expect((bodies[0].get('prefix') as File | null)?.name).toBe('new.png')
})
