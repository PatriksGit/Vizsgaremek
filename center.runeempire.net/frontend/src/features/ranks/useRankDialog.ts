import { useState } from 'react'

import type { Rank } from './api'

/**
 * One dialog's rank. The dialog keeps the rank's group (and the purchase its duration), not the rank: a refetch (a new
 * price) reaches an open dialog, and a rank or duration taken off sale closes it (R1, RP1). A closing dialog keeps
 * showing the last rank it had until its exit animation ends, never an empty frame or a 0-rune price (UI-N2, V3).
 */
export function useRankDialog(ranks: Rank[] | undefined) {
  const [shown, setShown] = useState<{ group: string; days?: number | null; open: boolean } | null>(null)
  const live =
    ranks?.find(
      (rank) => rank.group === shown?.group && (shown.days === undefined || rank.prices.some((price) => price.days === shown.days)),
    ) ?? null
  const [last, setLast] = useState(live)
  // Adjusting state while rendering (React's "storing information from previous renders"), not a ref read in render.
  if (live !== null && live !== last) setLast(live)

  return {
    rank: shown ? (live ?? last) : null,
    days: shown?.days ?? null,
    open: shown?.open === true,
    /** Still sold (for these days): a dialog about something off sale closes. */
    onSale: live !== null,
    show: (group: string, days?: number | null) => setShown({ group, days, open: true }),
    close: () => setShown((current) => current && { ...current, open: false }),
    /** The exit animation has finished: the rank can go. */
    closed: () => setShown(null),
  }
}
