/**
 * Regression test from the frontend review of 2026-12-04 (A2-3); the bug it guards against:
 * leaving the create page while a picked prefix is still being checked: the check finishes after the page is
 * gone, makes the preview's object URL anyway (setPicked on an unmounted page is dropped), and nothing ever revokes it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ManagementNewRankPage } from '@/features/management/ManagementNewRankPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis } from '@/test/fakeBackend'

const trimMock = vi.hoisted(() => vi.fn())
vi.mock('../trimTransparent', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../trimTransparent')>()),
  trimmedPng: trimMock,
}))

const originalAdapter = http.defaults.adapter
let made: string[] = []
let revoked: string[] = []
beforeAll(() => {
  stubBrowserApis()
  URL.createObjectURL = ((file: Blob) => {
    const url = `blob:${(file as File).name}-${made.length}`
    made.push(url)
    return url
  }) as typeof URL.createObjectURL
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url)
  }
})
afterEach(() => {
  cleanup()
  made = []
  revoked = []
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
const prefixFile = () => new File([new Uint8Array([...PNG_SIGNATURE, 0, 0, 0, 13])], 'prefix.png', { type: 'image/png' })

function renderPage() {
  installFakeBackend({})
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['account'], ACCOUNT)
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/management/gazdasag/uj-rang']}>
        <Link to="/management/naplo">Ugrás a Naplóra</Link>
        <Routes>
          <Route path="management/gazdasag/uj-rang" element={<ManagementNewRankPage />} />
          <Route path="management/naplo" element={<h1>Napló oldal</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const pickPrefix = (file: File) =>
  fireEvent.change(screen.getByLabelText('Prefix kép fájl'), { target: { files: [file] } })
const leave = () => fireEvent.click(screen.getByRole('link', { name: 'Ugrás a Naplóra' }))
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })

it('repro: leaving the page during a prefix check leaves no object URL behind', async () => {
  renderPage()
  const prefix = prefixFile()
  let finishTrim: (file: File) => void = () => {}
  trimMock.mockReturnValue(new Promise<File>((resolve) => (finishTrim = resolve)))
  pickPrefix(prefix)
  await settle()

  // The manager leaves while the trim works; it finishes afterwards.
  leave()
  expect(await screen.findByRole('heading', { name: 'Napló oldal' })).toBeTruthy()
  await act(async () => finishTrim(prefix))
  await settle()

  // The harm: an object URL made for a page that is gone, never revoked.
  expect(made.filter((url) => !revoked.includes(url))).toEqual([])
})

it('control: the same path without the trigger', async () => {
  renderPage()
  const prefix = prefixFile()
  trimMock.mockResolvedValue(prefix)
  pickPrefix(prefix)
  expect(await screen.findByText('prefix.png')).toBeTruthy()

  leave()
  expect(await screen.findByRole('heading', { name: 'Napló oldal' })).toBeTruthy()
  await settle()

  expect(made).toHaveLength(1)
  expect(made.filter((url) => !revoked.includes(url))).toEqual([])
})
