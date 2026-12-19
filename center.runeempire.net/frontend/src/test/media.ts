/**
 * Pretends the window matches exactly the given media queries (jsdom's own stub matches none), e.g. a tablet:
 * matchOnly(TABLET). Returns the function that puts the previous matchMedia back.
 */
export function matchOnly(queries: string[]) {
  const original = window.matchMedia
  window.matchMedia = ((query: string) => ({
    matches: queries.includes(query),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
  return () => {
    window.matchMedia = original
  }
}

/** A 768-1023 px window: below Tailwind's lg (useCompactList), not below md (useIsMobile). */
export const TABLET = ['(width < 64rem)']

/** A phone: below both. */
export const PHONE = ['(width < 48rem)', ...TABLET]
