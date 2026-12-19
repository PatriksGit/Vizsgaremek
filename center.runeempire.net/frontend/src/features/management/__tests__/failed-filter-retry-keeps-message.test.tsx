/**
 * Regression test (review 2026-12-19, A22-1). The bug it guards against:
 * the players table and the Napló keep the previous filter's rows while a new filter loads. When the new filter failed,
 * "Újrapróbálás" must stay with its message until the answer, not give way to the previous filter's rows.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { ManagementLogPage } from '@/features/management/ManagementLogPage'
import { ManagementPlayersPage } from '@/features/management/ManagementPlayersPage'
import { http } from '@/lib/api'
import { installFakeBackend, stubBrowserApis, type Reply } from '@/test/fakeBackend'

const originalAdapter = http.defaults.adapter
beforeAll(stubBrowserApis)
afterEach(() => {
  cleanup()
  http.defaults.adapter = originalAdapter
})

const PLAYER = {
  name: 'Steve',
  email: null,
  rank: null,
  two_factor_enabled: false,
  locked: false,
  online: false,
  last_login_at: null,
  registered_at: null,
}
const ENTRY = {
  id: 1,
  action: 'two_factor_disabled',
  manager: { name: 'Boss', email: 'boss@example.com' },
  target: { name: 'Steve', type: 'player' },
  old_value: null,
  new_value: null,
  created_at: '2026-11-26T09:00:00Z',
}

const LISTS = [
  {
    name: 'players',
    page: <ManagementPlayersPage />,
    path: '/management/players',
    body: { data: [PLAYER], meta: { page: 1, per_page: 25, total: 1, ranks: [] } },
    filter: { select: '2FA', value: 'be' },
    failed: 'Nem sikerült betölteni a játékosokat.',
  },
  {
    name: 'log',
    page: <ManagementLogPage />,
    path: '/management/actions',
    body: { data: [ENTRY], meta: { next_cursor: null } },
    filter: { select: 'Művelet', value: 'two_factor_disabled' },
    failed: 'Nem sikerült betölteni a naplót.',
  },
]

function show(page: ReactNode, path: string, answers: (() => Reply | Promise<Reply>)[]) {
  let calls = 0
  installFakeBackend({
    [`GET ${path}`]: () => answers[calls++](),
    'GET /ranks': () => ({ status: 200, data: { data: [] } }),
  })
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{page}</MemoryRouter>
    </QueryClientProvider>,
  )
  return () => calls
}

const refused = () => ({ status: 503, data: { message: 'Az adatbázis most nem érhető el.', code: 'database_down' } })
const held = () => new Promise<Reply>(() => {})

/** Presses "Újrapróbálás", the answer held back, and expects the message and the pressed button to stay. */
async function retryStays(failed: string, calls: () => number) {
  expect((await screen.findByRole('alert')).textContent).toBe(failed)
  // Offered only over a list with rows: not over the failure, so not while it is asked again either.
  expect(screen.queryByRole('button', { name: 'Szűrők törlése' })).toBeNull()
  const before = calls()
  fireEvent.click(screen.getByRole('button', { name: 'Újrapróbálás' }))
  await waitFor(() => expect(calls()).toBe(before + 1))
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  expect(screen.queryByRole('alert')?.textContent).toBe(failed)
  expect(screen.getByRole('button', { name: 'Újrapróbálás' }).getAttribute('aria-disabled')).toBe('true')
  expect(screen.queryByRole('button', { name: 'Szűrők törlése' })).toBeNull()
}

describe.each(LISTS)('$name', ({ page, path, body, filter, failed }) => {
  it('repro: a failed filter asked again keeps its message and button', async () => {
    const calls = show(page, path, [() => ({ status: 200, data: body }), refused, held])
    expect((await screen.findAllByRole('link', { name: 'Steve' })).length).toBe(1)
    fireEvent.change(screen.getByRole('combobox', { name: filter.select }), { target: { value: filter.value } })
    await retryStays(failed, calls)
  })

  it('control: a failed first load asked again keeps them', async () => {
    const calls = show(page, path, [refused, held])
    await retryStays(failed, calls)
  })
})
