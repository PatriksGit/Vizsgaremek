import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'

import { ErrorPage } from '@/components/ErrorPage'
import { useAccount } from '@/features/auth/queries'
import { useLastError } from '@/hooks/useLastError'
import { ApiError } from '@/lib/api'

/** Around every page: it waits for the session check, and shows the error page when that got no answer. */
export function RootLayout() {
  // A new page starts at its top, even when the tab bar was tapped from the bottom of a long one.
  // Not <ScrollRestoration />: every fresh page load shares its "default" key, so
  // opening another address in the same tab jumped to the last page's position.
  // A fragment (/jogi#aszf) names its own place: that page goes there itself.
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0)
  }, [pathname, hash])

  // Nothing until the session check first answers, so no page flashes before its guard decides.
  // Not isPending: a refetch after a failed check is pending again, and hiding the
  // pages then would remount them on every answer.
  const check = useAccount()
  // The page keeps the last failure's status while the failed check is asked again (coming back to the tab).
  const failure = useLastError(check)
  if (!check.isFetched) return null

  // Answered, but only with errors (a guest is null, not undefined): the server or its
  // database is down. The page shows the status; coming back to the tab or a refresh asks again.
  if (check.data === undefined) {
    return failure instanceof ApiError ? <ErrorPage status={failure.status} timedOut={failure.timedOut} /> : <ErrorPage />
  }

  return <Outlet />
}
