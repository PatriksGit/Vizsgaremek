import { useState } from 'react'
import { useLocation } from 'react-router'

/**
 * Whether a popup (the rail's group panel and bottom menu, the Management phone menu) is open, belonging to the page it
 * was opened on: a page change from anywhere (a row followed, a link on the page, Back) closes it, and coming back to
 * that page does not open it again.
 */
export function useOpenOnThisPage() {
  const { key } = useLocation()
  const [openOn, setOpenOn] = useState<string | null>(null)
  // Forgotten once the page changes, or Back to the page it was opened on would open it by itself.
  if (openOn !== null && openOn !== key) setOpenOn(null)
  return [openOn === key, (open: boolean) => setOpenOn(open ? key : null)] as const
}
