import { onlineManager, queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { matchPath, useLocation, useNavigate } from 'react-router'

import { MANAGEMENT_NAV, PAGES } from '@/config/nav'
import { useAccount } from '@/features/auth/queries'
import { useHere } from '@/hooks/useHere'
import { hasCode, http } from '@/lib/api'
import { getData } from '@/lib/resource'
import { toastError } from '@/lib/toastError'

/** GET /api/management/me: whether this browser holds the Google-confirmed management grant. */
type ManagementMe = { signed_in: false } | { signed_in: true; email: string; expires_at: string }

/**
 * Where the sign-in starts: a full-page navigation (a plain link or location.replace) or the popup's own window, never an XHR.
 * The backend sends a session with a live grant straight back to /management (the Áttekintés), anyone else to Google.
 */
export const GOOGLE_REDIRECT_URL = '/api/management/google/redirect'

/** The presence's own query: the peek's answers, and every sliding /me answer written over them (managementMeQuery). */
const managementPresenceKey = (uuid: string | undefined) => ['management', 'presence', uuid] as const

/**
 * Waits while the queries are paused (lib/queryPause.ts): `networkMode: 'always'` below does not, and asked during a
 * password change /management/me would carry the ending session and log the manager out. Offline is no pause.
 */
function queriesResumed(): Promise<void> {
  if (onlineManager.isOnline() || !navigator.onLine) return Promise.resolve()
  return new Promise((resolve) => {
    const stop = onlineManager.subscribe(() => {
      stop()
      resolve()
    })
  })
}

/**
 * One key and fetcher for the page's query and the menu's check, so the check's answer lands in the page's cache.
 * No retry and no focus/reconnect refetch HERE, for every caller.
 * Its answer is the presence's newest word too, so the menu's Kilépés shows at once after the Google sign-in, and the
 * presence asks again when THIS grant runs out.
 */
export function managementMeQuery(uuid: string | undefined) {
  return queryOptions({
    queryKey: ['management', 'me', uuid],
    queryFn: async (context) => {
      await queriesResumed()
      const me = await getData<ManagementMe>('/management/me')
      // Read only after the answer, like useAccount's: an ask that a login or a logout cancelled has no say any more.
      if (!context.signal.aborted) context.client.setQueryData(managementPresenceKey(uuid), me)
      return me
    },
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    // Offline the ask fails at once and the menu's click says why, instead of waiting in silence.
    networkMode: 'always',
  })
}

/** Asks for the grant now, whatever the cache holds (the menu's click, the popup's end). */
export function askManagementMe(client: QueryClient, uuid: string | undefined) {
  return client.fetchQuery({ ...managementMeQuery(uuid), staleTime: 0 })
}

/** How long an answer counts as fresh: the menu's check just before opening the page is not asked again. */
const FRESH_MS = 5_000

/**
 * The management grant of this browser session. No refetchInterval, no
 * refetch on focus and no retry: every call slides the backend's 30-minute
 * grant, so polling would keep it alive forever. A page arriving on a failed
 * answer still asks once (no retryOnMount: false), so Back after a failure is
 * not a blank page.
 */
export function useManagementMe({ enabled = true }: { enabled?: boolean } = {}) {
  const account = useAccount().data
  return useQuery({
    ...managementMeQuery(account?.uuid),
    staleTime: FRESH_MS,
    enabled: enabled && Boolean(account?.can_manage),
  })
}

function peekManagementMe(): Promise<ManagementMe> {
  // The flag in the path, not in params: one address per kind of ask (the sliding /me vs the peek).
  return getData<ManagementMe>('/management/me?peek=1')
}

/**
 * Whether this tab has a live management grant (owner, 2026-11-26): the account menu's and the Beállítások page's
 * "Management kilépés". Asked once per page load with /management/me?peek=1, which never slides the 30-minute
 * grant (a sliding ask would keep it alive while the manager only browses the site), and again by peek when the
 * grant runs out -- still alive (the tools slid it) keeps the row, lapsed hides it.
 * The last word wins: the frame's and the menu's own /me answers are written here as they arrive (managementMeQuery), the
 * logout and a lapsed grant's hand-off write "signed out" (forgetManagementPresence), a failed peek counts as no.
 */
export function useManagementPresence() {
  const account = useAccount().data
  const canManage = Boolean(account?.can_manage)
  const presence = useQuery({
    queryKey: managementPresenceKey(account?.uuid),
    queryFn: peekManagementMe,
    enabled: canManage,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: Infinity,
    // Again when the grant runs out. Never after a failure (it keeps the last good data, so its past expires_at
    // would ask every second), and a back-off when this clock already passed the server's expires_at (a clock
    // ahead of the server) -- why: the unthrottled /me asking every second.
    refetchInterval: (query) => {
      const answer = query.state.data
      if (query.state.status === 'error' || !answer?.signed_in) return false
      const left = Date.parse(answer.expires_at) - Date.now()
      return left > 0 ? left + 1_000 : 30_000
    },
    // In a background tab too: skipped there, the next ask would come only half an hour after the grant ran out.
    refetchIntervalInBackground: true,
  })
  // A failed peek keeps the old data: no (a revoked permission answers 403).
  return canManage && !presence.isError && presence.data?.signed_in === true
}

/** The grant is gone (the logout, a lapsed grant's answer): the menu's Kilépés goes too. */
function forgetManagementPresence(client: QueryClient) {
  client.setQueriesData({ queryKey: ['management', 'presence'] }, { signed_in: false })
}

/**
 * The 30-minute management grant can run out while a page is open: a management.sign_in_required answer marks the
 * management check stale, so ManagementPage asks again and forwards to Google. queryClient.ts calls it for every failure.
 */
export function handOffOnSignInRequired(client: QueryClient, error: unknown) {
  if (hasCode(error, 'management.sign_in_required')) {
    void client.invalidateQueries({ queryKey: ['management', 'me'] })
    forgetManagementPresence(client)
  }
}

/** The way back to the website, the grant kept: its name wherever it is offered (the frame's two menus, the failed check). */
export const BACK_TO_CENTER_LABEL = 'Vissza a Centerbe'

/** The way out's name, wherever it is offered (the rail menus' row, the Management phone panel's button). */
export const MANAGEMENT_LOGOUT_LABEL = 'Management kilépés'

/** Drops only the management grant; the website login stays. */
async function logoutManagement(): Promise<void> {
  await http.post('/management/logout')
}

/**
 * Kilépés: home afterwards, never a "signed out" cache entry -- why: a
 * signed-out /management forwards to Google at once, so the page must be left
 * first. replace: the back button cannot bring the ended dashboard back.
 * The logout route is behind the website login only, so it never answers
 * management.sign_in_required; a failure stays on the page with a toast, like the website's logout.
 */
export function useManagementLogout() {
  const navigate = useNavigate()
  const client = useQueryClient()
  const here = useHere()
  const inManagement = matchPath({ path: MANAGEMENT_NAV.to, end: false }, useLocation().pathname) !== null

  return useMutation({
    mutationFn: logoutManagement,
    onMutate: () => here.current,
    onSuccess: async (_answer, _variables, from) => {
      // An ask still on its way answers for the ended grant: dropped, or it would bring the grant back into the cache.
      await client.cancelQueries({ queryKey: ['management'] })
      // Every Management page must be left; a website page only when the player is still where they clicked.
      const stayed = inManagement ? here.current !== null : here.current === from
      if (stayed) await navigate(PAGES.home, { replace: true })
      // Stale, not refetched: the ended grant's answer must not open the dashboard again (Back within 5 s).
      void client.invalidateQueries({ queryKey: ['management', 'me'], refetchType: 'none' })
      forgetManagementPresence(client)
    },
    onError: toastError,
  })
}
