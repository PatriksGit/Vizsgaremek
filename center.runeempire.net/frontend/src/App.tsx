import { QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { useEffect } from 'react'
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router'

import { ErrorPage } from '@/components/ErrorPage'
import { SiteFooter } from '@/components/SiteFooter'
import { Toaster } from '@/components/ui/sonner'
import { AccountPage } from '@/features/account/AccountPage'
import { AppLayout } from '@/features/app/AppLayout'
import { MANAGEMENT_NAV, MANAGEMENT_PAGES, MANAGEMENT_RANKS_SEGMENT, NAV } from '@/features/app/nav'
import { SectionPage } from '@/features/app/SectionPage'
import { AuthPage } from '@/features/auth/AuthPage'
import { GuestOnly, RequireAccount } from '@/features/auth/guards'
import { useAccount } from '@/features/auth/queries'
import { ManagementLogPage } from '@/features/management/ManagementLogPage'
import { ManagementPage } from '@/features/management/ManagementPage'
import { ManagementPlayerPage } from '@/features/management/ManagementPlayerPage'
import { ManagementPlayersPage } from '@/features/management/ManagementPlayersPage'
import { ManagementOverviewPage } from '@/features/management/ManagementOverviewPage'
import { ManagementNewRankPage } from '@/features/management/ManagementNewRankPage'
import { ManagementRankPage } from '@/features/management/ManagementRankPage'
import { ManagementRanksPage } from '@/features/management/ManagementRanksPage'
import { RequireManager } from '@/features/management/RequireManager'
import { HomePage } from '@/features/home/HomePage'
import { PlayerProfilePage } from '@/features/players/PlayerProfilePage'
import { PlayersPage } from '@/features/players/PlayersPage'
import { RanksPage } from '@/features/ranks/RanksPage'
import { RuneLogPage } from '@/features/runes/RuneLogPage'
import { TransferPage } from '@/features/runes/TransferPage'
import { ApiError } from '@/lib/api'
import { useLastError } from '@/lib/lastError'
import { queryClient } from '@/queryClient'

function RootLayout() {
  // A new page starts at its top, even when the tab bar was tapped from the bottom of a long one.
  // Not <ScrollRestoration />: every fresh page load shares its "default" key, so
  // opening another address in the same tab jumped to the last page's position.
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  // Nothing until the session check first answers, so no page flashes before its guard decides.
  // Not isPending: a refetch after a failed check is pending again, and hiding the
  // pages then would remount them on every answer.
  const check = useAccount()
  // The page keeps the last failure's status while the failed check is asked again (coming back to the tab).
  const failure = useLastError(check)
  if (!check.isFetched) return null

  // Answered, but only with errors (a guest is null, not undefined): the server or its
  // database is down. The page shows the status; coming back to the tab or a refresh asks again.
  if (check.data === undefined) return <ErrorPage status={failure instanceof ApiError ? failure.status : undefined} />

  return <Outlet />
}

/** The menu's groups: each one's page lists its pages (Rúnák on phones, where the tab bar has no groups). */
const groupPages = NAV.filter((item) => item.children).map((item) => ({
  path: item.to.slice(1),
  element: <SectionPage item={item} />,
}))

const router = createBrowserRouter([
  {
    element: <RootLayout />,
    // A page that crashes shows this instead of a blank screen; a page refresh asks again.
    errorElement: <ErrorPage />,
    children: [
      {
        // The logged-in pages share the menu and the frame (Management has its own, below).
        element: (
          <RequireAccount>
            <AppLayout />
          </RequireAccount>
        ),
        children: [
          { index: true, element: <HomePage /> },
          { path: 'beallitasok', element: <AccountPage /> },
          { path: 'rangok', element: <RanksPage /> },
          { path: 'runak/atutalas', element: <TransferPage /> },
          { path: 'runak/naplo', element: <RuneLogPage /> },
          { path: 'jatekosok', element: <PlayersPage /> },
          { path: 'jatekosok/:name', element: <PlayerProfilePage /> },
          ...groupPages,
        ],
      },
      {
        path: MANAGEMENT_NAV.to.slice(1),
        // Management has its own frame, not the app's menu (owner, 2026-12-01): ManagementPage is the one sign-in
        // flow and, once signed in, the frame around the Áttekintés or a tool's page (owner, 2026-11-26).
        element: (
          <RequireAccount>
            <RequireManager>
              <ManagementPage />
            </RequireManager>
          </RequireAccount>
        ),
        children: [
          { index: true, element: <ManagementOverviewPage /> },
          { path: MANAGEMENT_PAGES.players.slice(MANAGEMENT_NAV.to.length + 1), element: <ManagementPlayersPage /> },
          { path: `${MANAGEMENT_PAGES.players.slice(MANAGEMENT_NAV.to.length + 1)}/:name`, element: <ManagementPlayerPage /> },
          { path: MANAGEMENT_PAGES.log.slice(MANAGEMENT_NAV.to.length + 1), element: <ManagementLogPage /> },
          { path: MANAGEMENT_PAGES.economy.slice(MANAGEMENT_NAV.to.length + 1), element: <ManagementRanksPage /> },
          { path: MANAGEMENT_PAGES.newRank.slice(MANAGEMENT_NAV.to.length + 1), element: <ManagementNewRankPage /> },
          { path: `${MANAGEMENT_PAGES.economy.slice(MANAGEMENT_NAV.to.length + 1)}/${MANAGEMENT_RANKS_SEGMENT}/:group`, element: <ManagementRankPage /> },
        ],
      },
      {
        // One parent for the three paths keeps the card mounted, so it can animate
        // between them; the children only name the paths and render nothing.
        element: (
          <GuestOnly>
            <AuthPage />
            <SiteFooter />
          </GuestOnly>
        ),
        children: [
          { path: 'login', element: null },
          { path: 'register', element: null },
          // The forgotten password panel; a logged-in visitor may open it too (GuestOnly lets it through).
          { path: 'forgot-password', element: null },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster position="top-center" />
      {/*
       * Rendered only in development; production builds replace it with nothing.
       * Top right: at the bottom it would sit on the phone tab bar's tabs, top left on the sidebar's logo.
       */}
      <ReactQueryDevtools buttonPosition="top-right" />
    </QueryClientProvider>
  )
}
