/** A matchMedia that answers with `matches`; jsdom has none. */
export function fakeMatchMedia(matches: (query: string) => boolean) {
  return ((query: string) => ({
    matches: matches(query),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

/**
 * Pretends the window matches exactly the given media queries (stubBrowserApis's matches none), e.g. a tablet:
 * matchOnly(TABLET). Returns the function that puts the previous matchMedia back.
 */
export function matchOnly(queries: string[]) {
  const original = window.matchMedia
  window.matchMedia = fakeMatchMedia((query) => queries.includes(query))
  return () => {
    window.matchMedia = original
  }
}

/** A 768-1023 px window: below Tailwind's lg (useCompactList), not below md (useIsMobile). */
export const TABLET = ['(width < 64rem)']

/** A phone: below both. */
export const PHONE = ['(width < 48rem)', ...TABLET]
