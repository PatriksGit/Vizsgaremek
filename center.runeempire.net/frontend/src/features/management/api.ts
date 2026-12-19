import { isCancelledError, queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useRef, type MouseEvent } from 'react'
import { matchPath, useLocation, useNavigate } from 'react-router'

import { MANAGEMENT_NAV } from '@/features/app/nav'
import type { Account } from '@/features/auth/api'
import { accountQueryKey, useAccount } from '@/features/auth/queries'
import { useIsMobile } from '@/hooks/use-mobile'
import { ApiError, http } from '@/lib/api'
import { getData } from '@/lib/resource'
import { useHere } from '@/lib/here'
import { toastError } from '@/lib/toastError'

import { openSignInPopup, watchSignInPopup, type PopupResult } from './popupSignIn'
import { toastSignInError } from './signInErrors'

/** GET /api/management/me: whether this browser holds the Google-confirmed management grant. */
type ManagementMe = { signed_in: false } | { signed_in: true; email: string; expires_at: string }

/**
 * Where the sign-in starts: a full-page navigation (a plain link or location.replace) or the popup's own window, never an XHR.
 * The backend sends a session with a live grant straight back to /management (the Áttekintés), anyone else to Google.
 */
export const GOOGLE_REDIRECT_URL = '/api/management/google/redirect'

/** The presence's own query: the peek's answers, and every sliding /me answer written over them (managementMeQuery). */
export const managementPresenceKey = (uuid: string | undefined) => ['management', 'presence', uuid] as const

/**
 * One key and fetcher for the page's query and the menu's check, so the check's answer lands in the page's cache.
 * No retry and no focus/reconnect refetch HERE, for every caller (final review 2026-11-26).
 * Its answer is the presence's newest word too, so the menu's Kilépés shows at once after the Google sign-in, and the
 * presence asks again when THIS grant runs out.
 */
function managementMeQuery(uuid: string | undefined) {
  return queryOptions({
    queryKey: ['management', 'me', uuid],
    queryFn: async (context) => {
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

/** How long an answer counts as fresh: the menu's check just before opening the page is not asked again. */
const FRESH_MS = 5_000

/**
 * The management grant of this browser session. No refetchInterval, no
 * refetch on focus and no retry: every call slides the backend's 30-minute
 * grant, so polling would keep it alive forever. A page arriving on a failed
 * answer still asks once (no retryOnMount: false), so Back after a failure is
 * not a blank page (review AM-1 path2).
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
    // ahead of the server) -- why: the unthrottled /me asking every second (final review 2026-11-26).
    refetchInterval: (query) => {
      const answer = query.state.data
      if (query.state.status === 'error' || !answer?.signed_in) return false
      const left = Date.parse(answer.expires_at) - Date.now()
      return left > 0 ? left + 1_000 : 30_000
    },
  })
  // A failed peek keeps the old data: no (a revoked permission answers 403).
  return canManage && !presence.isError && presence.data?.signed_in === true
}

/** The grant is gone (the logout, a lapsed grant's answer): the menu's Kilépés goes too. */
export function forgetManagementPresence(client: QueryClient) {
  client.setQueriesData({ queryKey: ['management', 'presence'] }, { signed_in: false })
}

/**
 * The 30-minute management grant can run out while a page is open: a management.sign_in_required answer marks the
 * management check stale, so ManagementPage asks again and forwards to Google. queryClient.ts calls it for every failure.
 */
export function handOffOnSignInRequired(client: QueryClient, error: unknown) {
  if (error instanceof ApiError && error.code === 'management.sign_in_required') {
    void client.invalidateQueries({ queryKey: ['management', 'me'] })
    forgetManagementPresence(client)
  }
}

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
      if (stayed) await navigate('/', { replace: true })
      // Stale, not refetched: the ended grant's answer must not open the dashboard again (Back within 5 s).
      void client.invalidateQueries({ queryKey: ['management', 'me'], refetchType: 'none' })
      forgetManagementPresence(client)
    },
    onError: toastError,
  })
}

/**
 * The Management menu item's click (owner, 2026-11-23): ask the backend first, staying on the current
 * page. A live grant opens /management inside the app (no reload, the answer is already there); without
 * one the browser goes straight to Google, so the management page never starts loading. A click with a
 * modifier key (new tab) keeps the link's own behaviour.
 * On a desktop without a live grant (presence false) the click instead opens Google's sign-in in a small
 * popup at once (popupSignIn.ts) and the tab stays on its page; the popup's answer only makes the tab ask
 * /management/me again, which alone opens Management. On a phone, with a live grant, or when the browser blocks
 * the popup, the check-then-redirect path above runs unchanged.
 * Its callers (the account menu, Beállítások) are never on a management page: those have their own frame.
 */
export function useOpenManagement() {
  const client = useQueryClient()
  const navigate = useNavigate()
  const account = useAccount().data
  // Read at click time: the popup is for a desktop without a live grant (the presence's newest-answer logic).
  const isMobile = useIsMobile()
  const signedIn = useManagementPresence()
  // One check at a time: a second tap while the first is on its way does nothing.
  const checking = useRef(false)
  // The page the player is on: an answer that arrives after they moved on (or this menu unmounted) is dropped.
  const here = useHere()

  /**
   * Waits for the popup's answer. The popup's message and the tab's focus only trigger a FRESH /management/me
   * (a message carries no authority): Management opens only when that says signed_in. One finish per watch:
   * focus and visibilitychange can both fire, so `settled`, fetchQuery's dedupe and `toasted` make a repeat harmless.
   */
  function watchPopup(watchId: string) {
    const uuid = account?.uuid
    let settled = false
    let toasted = false
    const stop = watchSignInPopup(watchId, { onMessage, onFocus: check })

    // A login or logout meanwhile: this watch belongs to the click's account only.
    function dropped() {
      if (client.getQueryData<Account | null>(accountQueryKey)?.uuid === uuid) return false
      stop()
      return true
    }

    async function check() {
      if (settled || dropped()) return
      try {
        const me = await client.fetchQuery({ ...managementMeQuery(uuid), staleTime: 0, retry: false })
        if (settled) return
        if (me.signed_in) {
          settled = true
          stop()
          navigate(MANAGEMENT_NAV.to)
        }
      } catch (error) {
        // Cancelled by a login or logout meanwhile: nothing to say. A failing /me toasts at most once per watch.
        if (isCancelledError(error) || settled || toasted) return
        toasted = true
        toastError(error)
      }
    }

    // Unlike the check path below, this finish ignores `here` (the location key): the click is followed through
    // even if the player browsed on meanwhile (a slow Google 2-step prompt).
    function onMessage({ path, error, email }: PopupResult) {
      if (settled || dropped()) return
      if (error !== null) {
        settled = true
        toastSignInError(error, email)
      } else if (path === '/login') {
        // The backend found no website login (a 401 landing): the session ended, so ask for the account again.
        void client.invalidateQueries({ queryKey: accountQueryKey })
      } else {
        // An older check (the tab's focus) may have left before Google finished: ask anew instead of sharing its answer.
        void client.cancelQueries({ queryKey: managementMeQuery(uuid).queryKey }).then(check)
      }
    }
  }

  return async (event: MouseEvent) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    // Desktop without a live grant: Google opens in a popup and the tab stays here. window.open must run
    // synchronously in the click, before any await. A blocked popup (null) falls through to the full-page path.
    if (!isMobile && !signedIn) {
      const watchId = crypto.randomUUID()
      if (openSignInPopup(watchId)) {
        watchPopup(watchId)
        return
      }
    }
    if (checking.current) return
    checking.current = true
    const from = here.current
    try {
      const me = await client.fetchQuery({ ...managementMeQuery(account?.uuid), staleTime: 0, retry: false })
      if (here.current !== from) return
      if (me.signed_in) navigate(MANAGEMENT_NAV.to)
      else window.location.assign(GOOGLE_REDIRECT_URL)
    } catch (error) {
      // Cancelled by a login or logout meanwhile (setAccount cancels every query): nothing to say.
      if (isCancelledError(error)) return
      // A failure that arrives after the player moved on (a 15 s timeout) is dropped like a late answer.
      if (here.current !== from) return
      toastError(error)
    } finally {
      checking.current = false
    }
  }
}
