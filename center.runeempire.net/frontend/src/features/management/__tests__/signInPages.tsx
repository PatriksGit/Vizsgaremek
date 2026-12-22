import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createMemoryRouter, MemoryRouter, Outlet, Route, RouterProvider, Routes } from 'react-router'
import { expect } from 'vitest'

import { AccountPage } from '@/features/account/AccountPage'
import { AppLayout } from '@/features/app/AppLayout'
import type { Account } from '@/features/auth/api'
import { ManagementPage } from '@/features/management/ManagementPage'
import { RequireManager } from '@/features/management/signIn/RequireManager'
import { MANAGER } from '@/test/manager'

/*
 * What the tests of the Management sign-in share: the website and Management, shown over the fake backend the test has
 * installed.
 */

function loggedIn(account: Account) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['account'], account)
  return client
}

const management = (
  <RequireManager>
    <ManagementPage />
  </RequireManager>
)

/** The website in its layout and Management beside it with its own frame, as in App.tsx. `beside` is a probe of the test. */
export function renderWebsite(
  path: string,
  { account = MANAGER, home = <h1>Főoldal</h1>, beside }: { account?: Account; home?: ReactNode; beside?: ReactNode } = {},
) {
  render(
    <QueryClientProvider client={loggedIn(account)}>
      <MemoryRouter initialEntries={[path]}>
        {beside}
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={home} />
            <Route path="beallitasok" element={<AccountPage />} />
            <Route path="*" element={<h1>Másik oldal</h1>} />
          </Route>
          <Route path="management" element={management}>
            <Route index element={<p>Áttekintés oldal</p>} />
            <Route path="jatekosok" element={<p>Játékosok oldal</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

/** Beállítások (its "Megnyitás" opens Management) in a data router like the app's; `home` is the page at "/". */
export function renderSettings(home: ReactNode = <AccountPage />) {
  const client = loggedIn(MANAGER)
  const router = createMemoryRouter(
    [
      {
        element: <Outlet />,
        children: [
          { path: '/', element: home },
          { path: 'beallitasok', element: <AccountPage /> },
          { path: 'management', element: management, children: [{ index: true, element: <p>Áttekintés oldal</p> }] },
        ],
      },
    ],
    { initialEntries: ['/beallitasok'] },
  )
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { client, router }
}

/** The Management frame's own menu, null while the frame does not show. */
export const frame = () => screen.queryByRole('navigation', { name: 'Management' })

/** Signed in: the Management frame with its own menu. */
export async function frameShown() {
  const nav = await screen.findByRole('navigation', { name: 'Management' })
  expect(within(nav).getByRole('link', { name: 'Áttekintés' })).toBeTruthy()
}
