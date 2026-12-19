import { isCancelledError, useQueryClient } from '@tanstack/react-query'
import { useRef, type MouseEvent } from 'react'
import { useNavigate } from 'react-router'

import { MANAGEMENT_NAV } from '@/features/app/nav'
import { useAccount } from '@/features/auth/queries'
import { useIsMobile } from '@/hooks/use-mobile'
import { useHere } from '@/hooks/useHere'
import { toastError } from '@/lib/toastError'

import { askManagementMe, GOOGLE_REDIRECT_URL, useManagementPresence } from './api'
import { signInWithPopup } from './signInWithPopup'

/**
 * The Management menu item's click (owner, 2026-11-23): ask the backend first, staying on the current
 * page. A live grant opens /management inside the app (no reload, the answer is already there); without
 * one the browser goes straight to Google, so the management page never starts loading. A click with a
 * modifier key (new tab) keeps the link's own behaviour.
 * On a desktop without a live grant (presence false) the click instead opens Google's sign-in in a small
 * popup at once (signInWithPopup.ts) and the tab stays on its page. On a phone, with a live grant, or when the
 * browser blocks the popup, the check-then-redirect path runs.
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

  return async (event: MouseEvent) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const openManagement = () => navigate(MANAGEMENT_NAV.to)
    // Before any await: the browser lets a window open only synchronously in the click.
    if (!isMobile && !signedIn && signInWithPopup(client, account?.uuid, openManagement)) return
    if (checking.current) return
    checking.current = true
    const from = here.current
    try {
      const me = await askManagementMe(client, account?.uuid)
      if (here.current !== from) return
      if (me.signed_in) openManagement()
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
