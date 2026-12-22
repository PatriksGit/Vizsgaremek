/**
 * Regression test. The bug it guards against:
 * "Létrehozás" pressed while the picked prefix is still being checked (the async PNG check + canvas trim)
 * creates the rank WITHOUT the prefix the manager picked (or, after a replacement, with the OLD one), and says
 * "Rang létrehozva.".
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'

import { ManagementNewRankPage } from '@/features/management/ranks/ManagementNewRankPage'
import { installFakeBackend } from '@/test/fakeBackend'
import { RANK } from '@/test/managementRankPages'
import { toastMock } from '@/test/toastMock'

const trimMock = vi.hoisted(() => vi.fn())
vi.mock('@/features/management/ranks/trimTransparent', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/management/ranks/trimTransparent')>()),
  trimmedPng: trimMock,
}))

beforeAll(() => {
  URL.createObjectURL = vi.fn((file: Blob) => `blob:${(file as File).name}`) as unknown as typeof URL.createObjectURL
  URL.revokeObjectURL = vi.fn()
})
afterEach(() => {
  cleanup()
  trimMock.mockReset()
})

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function Where() {
  return <p>{`at ${useLocation().pathname}`}</p>
}

function renderPage() {
  const bodies: FormData[] = []
  installFakeBackend({
    'POST /management/ranks': (config) => {
      bodies.push(config.data as FormData)
      return { status: 201, data: { data: { ...RANK, group: 'vip', name: 'Vip' } } }
    },
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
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

it('Létrehozás waits for the picked prefix check', async () => {
  const bodies = renderPage()
  fillText()
  const prefix = prefixFile()
  // The canvas trim is still working when the manager presses Létrehozás (a big PNG, a slow machine).
  let finishTrim: (file: File) => void = () => {}
  trimMock.mockReturnValue(new Promise<File>((resolve) => (finishTrim = resolve)))
  fireEvent.change(input('Prefix kép fájl'), { target: { files: [prefix] } })
  // Let the signature read (FileReader) finish, so the check is inside the trim.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  expect(trimMock).toHaveBeenCalledTimes(1)

  fireEvent.click(screen.getByRole('button', { name: /^Létrehozás/ }))
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
  await act(async () => finishTrim(prefix))
  // A page that held the press back is pressed again once the check is done.
  if (bodies.length === 0) fireEvent.click(screen.getByRole('button', { name: /^Létrehozás/ }))
  expect(await screen.findByText('at /management/gazdasag/rangok/vip')).toBeTruthy()

  expect(toastMock.success).toHaveBeenCalledWith('Rang létrehozva.')
  expect(bodies).toHaveLength(1)
  // The harm: the rank was created without the prefix the manager had picked.
  expect(bodies[0].get('prefix')).toBe(prefix)
})

it('a prefix whose check is done is created with the rank', async () => {
  const bodies = renderPage()
  fillText()
  const prefix = prefixFile()
  trimMock.mockResolvedValue(prefix)
  fireEvent.change(input('Prefix kép fájl'), { target: { files: [prefix] } })
  // The check finished: the tile shows the picked file.
  expect(await screen.findByText('prefix.png')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: /^Létrehozás/ }))
  expect(await screen.findByText('at /management/gazdasag/rangok/vip')).toBeTruthy()
  expect(bodies).toHaveLength(1)
  expect(bodies[0].get('prefix')).toBe(prefix)
})

it('a replacement prefix still being checked is not created with the old one', async () => {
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

it('a replacement whose check is done is created with the rank', async () => {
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
