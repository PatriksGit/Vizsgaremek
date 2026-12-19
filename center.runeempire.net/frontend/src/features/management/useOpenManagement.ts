import { isCancelledError, useQueryClient } from '@tanstack/react-query'
import { useRef, type MouseEvent } from 'react'
import { useNavigate } from 'react-router'

import { MANAGEMENT_NAV } from '@/features/app/nav'
import type { Account } from '@/features/auth/api'
import { accountQueryKey, useAccount } from '@/features/auth/queries'
import { useIsMobile } from '@/hooks/use-mobile'
import { useHere } from '@/hooks/useHere'
import { toastError } from '@/lib/toastError'

import { GOOGLE_REDIRECT_URL, managementMeQuery, useManagementPresence } from './api'
import { openSignInPopup, watchSignInPopup, type PopupResult } from './popupSignIn'
import { toastSignInError } from './signInErrors'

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
