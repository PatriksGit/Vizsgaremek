import { isCancelledError, type QueryClient } from '@tanstack/react-query'

import type { Account } from '@/features/auth/api'
import { accountQueryKey } from '@/features/auth/queries'
import { toastError } from '@/lib/toastError'

import { askManagementMe, managementMeQuery } from './api'
import { openSignInPopup, watchSignInPopup, type PopupResult } from './popupSignIn'
import { toastSignInError } from './signInErrors'

/**
 * Opens Google's sign-in in the popup and follows it to its end; false when the browser blocked the popup.
 * The popup's message and the tab's focus only trigger a FRESH /management/me (a message carries no authority):
 * `onSignedIn` runs only when that says signed_in, also when the player browsed on meanwhile (a slow Google 2-step
 * prompt). One finish per popup: focus and visibilitychange can both fire, so `settled`, fetchQuery's dedupe and
 * `toasted` make a repeat harmless.
 */
export function signInWithPopup(client: QueryClient, uuid: string | undefined, onSignedIn: () => void): boolean {
  const watchId = crypto.randomUUID()
  if (!openSignInPopup(watchId)) return false

  let settled = false
  let toasted = false

  // A login or logout meanwhile: this watch belongs to the click's account only.
  function dropped() {
    if (client.getQueryData<Account | null>(accountQueryKey)?.uuid === uuid) return false
    stop()
    return true
  }

  async function check() {
    if (settled || dropped()) return
    try {
      const me = await askManagementMe(client, uuid)
      if (settled) return
      if (me.signed_in) {
        settled = true
        stop()
        onSignedIn()
      }
    } catch (error) {
      // Cancelled by a login or logout meanwhile: nothing to say. A failing /me is said once while the watch runs.
      if (isCancelledError(error) || settled || toasted) return
      toasted = true
      toastError(error)
    }
  }

  function onMessage({ path, error, email }: PopupResult) {
    if (settled || dropped()) return
    if (error !== null) {
      settled = true
      toastSignInError(error, email)
    } else if (path === '/login') {
      // The backend found no website login (a 401 landing): the session ended, so ask for the account again.
      void client.invalidateQueries({ queryKey: accountQueryKey })
    } else {
      // The watch is over, so a failure of this last check is always said, also after an earlier one.
      toasted = false
      // An older check (the tab's focus) may have left before Google finished: ask anew instead of sharing its answer.
      void client.cancelQueries({ queryKey: managementMeQuery(uuid).queryKey }).then(check)
    }
  }

  const stop = watchSignInPopup(watchId, { onMessage, onFocus: check })
  return true
}
