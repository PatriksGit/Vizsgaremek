import { useState } from 'react'

import type { Rank } from './api'

/**
 * One dialog's rank. The dialog keeps the rank's group (and the purchase its duration), not the rank: a refetch (a new
 * price) reaches an open dialog, and a rank or duration taken off sale closes it. A closing dialog keeps showing the
 * last rank it had until its exit animation ends, never an empty frame or a 0-rune price.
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
    /** The rank shown; null keeps the dialog shut. */
    rank: shown ? (live ?? last) : null,
    /** The days whose button was pressed; null: for good. */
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

/** A dialog about one rank gets all of it: what it shows, and what it says when it closes. */
export type RankDialog = ReturnType<typeof useRankDialog>
