import { QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router'

import { ErrorPage } from '@/components/ErrorPage'
import { SiteFooter } from '@/components/SiteFooter'
import { Toaster } from '@/components/ui/sonner'
import { isNavGroup, MANAGEMENT_NAV, MANAGEMENT_PAGES, MANAGEMENT_RANKS_SEGMENT, NAV, PAGES } from '@/config/nav'
import { LEGAL_PATH } from '@/config/site'
import { AccountPage } from '@/features/account/AccountPage'
import { AppLayout } from '@/features/app/AppLayout'
import { RootLayout } from '@/features/app/RootLayout'
import { SectionPage } from '@/features/app/SectionPage'
import { AuthPage } from '@/features/auth/AuthPage'
import { GuestOnly, RequireAccount } from '@/features/auth/guards'
import { HomePage } from '@/features/home/HomePage'
import { LegalPage } from '@/features/legal/LegalPage'
import { ManagementLogPage } from '@/features/management/log/ManagementLogPage'
import { ManagementPage } from '@/features/management/ManagementPage'
import { ManagementOverviewPage } from '@/features/management/overview/ManagementOverviewPage'
import { ManagementPlayerPage } from '@/features/management/players/ManagementPlayerPage'
import { ManagementPlayersPage } from '@/features/management/players/ManagementPlayersPage'
import { ManagementNewRankPage } from '@/features/management/ranks/ManagementNewRankPage'
import { ManagementRankPage } from '@/features/management/ranks/ManagementRankPage'
import { ManagementRanksPage } from '@/features/management/ranks/ManagementRanksPage'
import { RequireManager } from '@/features/management/signIn/RequireManager'
import { PlayerProfilePage } from '@/features/players/PlayerProfilePage'
import { PlayersPage } from '@/features/players/PlayersPage'
import { RanksPage } from '@/features/ranks/RanksPage'
import { RuneLogPage } from '@/features/runes/RuneLogPage'
import { TransferPage } from '@/features/runes/TransferPage'
import { queryClient } from '@/queryClient'

/** The menu's groups: each one's page lists its pages (Rúnák on phones, where the tab bar has no groups). */
const groupPages = NAV.filter(isNavGroup).map((item) => ({
  path: item.to,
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
          { path: PAGES.settings, element: <AccountPage /> },
          { path: PAGES.ranks, element: <RanksPage /> },
          { path: PAGES.transfer, element: <TransferPage /> },
          { path: PAGES.runeLog, element: <RuneLogPage /> },
          { path: PAGES.players, element: <PlayersPage /> },
          { path: `${PAGES.players}/:name`, element: <PlayerProfilePage /> },
          ...groupPages,
        ],
      },
      {
        path: MANAGEMENT_NAV.to,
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
          { path: MANAGEMENT_PAGES.players, element: <ManagementPlayersPage /> },
          { path: `${MANAGEMENT_PAGES.players}/:name`, element: <ManagementPlayerPage /> },
          { path: MANAGEMENT_PAGES.log, element: <ManagementLogPage /> },
          { path: MANAGEMENT_PAGES.economy, element: <ManagementRanksPage /> },
          { path: MANAGEMENT_PAGES.newRank, element: <ManagementNewRankPage /> },
          { path: `${MANAGEMENT_PAGES.economy}/${MANAGEMENT_RANKS_SEGMENT}/:group`, element: <ManagementRankPage /> },
        ],
      },
      {
        // One parent for the three paths keeps the card mounted, so it can animate
        // between them; the children only name the paths and render nothing.
        element: (
          <GuestOnly>
            <AuthPage />
            <SiteFooter keepsPage />
          </GuestOnly>
        ),
        children: [
          { path: 'login', element: null },
          { path: 'register', element: null },
          // The forgotten password panel; a logged-in visitor may open it too (GuestOnly lets it through).
          { path: 'forgot-password', element: null },
        ],
      },
      // Open to everyone: a guest reads it before registering, a player at any time.
      { path: LEGAL_PATH, element: <LegalPage /> },
      { path: '*', element: <Navigate to={PAGES.home} replace /> },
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
       * Top right: at the bottom it would sit on the phone tab bar's tabs, top left on the rail's logo.
       */}
      <ReactQueryDevtools buttonPosition="top-right" />
    </QueryClientProvider>
  )
}
