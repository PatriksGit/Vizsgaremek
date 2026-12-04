import { MANAGEMENT_NAV } from '@/features/app/nav'
import { GOOGLE_REDIRECT_URL } from '@/features/management/api'
import { POPUP_CHANNEL, POPUP_MARKER, POPUP_START_PATH } from '@/features/management/popupSignIn'

// The popup window's own boot (spec 2026-12-03), run from main.tsx before the app renders: the popup is
// the same SPA, but its start page and its landing page must not mount it.

/** A cross-origin opener throws on location.origin; it could read popup.closed and learn who is staff (review I3). */
function hasSameOriginOpener(): boolean {
  try {
    return window.opener?.location.origin === location.origin
  } catch {
    return false
  }
}

/** True when this window was handled here (the caller renders nothing). */
export function bootPopupWindow(): boolean {
  // Blocked site data makes sessionStorage throw: no storage means no marker, so this is no popup and the app boots.
  let marker: string | null
  try {
    marker = sessionStorage.getItem(POPUP_MARKER)
  } catch {
    return false
  }

  if (location.pathname === POPUP_START_PATH) {
    const watchId = location.hash.slice(1)
    // A marker already there is the reused named window, opened again by a new click.
    if (watchId && (hasSameOriginOpener() || marker !== null)) {
      sessionStorage.setItem(POPUP_MARKER, watchId)
      // The popup leaves for Google, so cut its tie to the tab: Google's pages get no opener.
      window.opener = null
      location.replace(GOOGLE_REDIRECT_URL)
    } else {
      location.replace(MANAGEMENT_NAV.to)
    }
    return true
  }

  if (marker === null) return false

  // The landing: tell the tab where the sign-in ended, then go away. The tab checks /management/me itself.
  sessionStorage.removeItem(POPUP_MARKER)
  const params = new URLSearchParams(location.search)
  const channel = new BroadcastChannel(POPUP_CHANNEL)
  channel.postMessage({ id: marker, path: location.pathname, error: params.get('error'), email: params.get('email') })
  channel.close()
  window.close()

  // A window the script did not open cannot close itself: leave a line instead of the app.
  const text = document.createElement('p')
  text.className = 'flex min-h-svh items-center justify-center p-6 text-center text-muted-foreground'
  text.textContent = 'Bezárhatod ezt az ablakot.'
  document.getElementById('root')?.replaceChildren(text)
  return true
}
