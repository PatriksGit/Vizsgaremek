import { useIsMobile, useMediaQuery } from '@/hooks/use-mobile'

/** Tailwind's max-lg, in rem like Tailwind's own breakpoints, so a larger browser text size moves it the same way. */
const QUERY = '(width < 64rem)'

/**
 * Whether the Management lists show their card tree instead of their table: on phones, and below lg -- why: beside
 * the md rail a 768-1023 px window leaves a 590-845 px card, too narrow for the tables (670-840 px of content), which
 * only scrolled sideways there with their last columns out of sight (impeccable adapt, 2026-12-04).
 */
export function useCompactList() {
  const phone = useIsMobile()
  const narrow = useMediaQuery(QUERY)
  return phone || narrow
}
