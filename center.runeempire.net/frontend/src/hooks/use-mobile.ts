import { useCallback, useSyncExternalStore } from "react"

/** Whether the window matches a media query, followed as it changes. */
export function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query)
      mql.addEventListener("change", onChange)
      return () => mql.removeEventListener("change", onChange)
    },
    [query],
  )
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}

/**
 * Whether the window is narrower than Tailwind's md breakpoint (phones: the tab bar instead of the sidebar). In rem like
 * md itself, so a larger browser text size moves both together.
 */
export function useIsMobile() {
  return useMediaQuery("(width < 48rem)")
}
