import { faCoins } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { type ReactNode, useState } from 'react'

import { NoData } from '@/components/app/NoData'
import { panelLook } from '@/components/app/Panel'
import { Skeleton } from '@/components/ui/skeleton'
import { useCountUp } from '@/hooks/useCountUp'
import { countFormat } from '@/lib/budapest'
import { enterAfter } from '@/lib/motion'
import { cn } from '@/lib/utils'

/**
 * The player's runes above the rank cards (owner, 2026-11-17: every button
 * carries a price, so the balance is in view too) and above the Napló. No top-up link: rune buying
 * is hidden until there is a company (owner, 2026-11-22).
 * undefined while the stats load (a skeleton), null when they cannot be read (a dash).
 * `sticky` (the rank shop): it stays in view while the cards scroll, on phones under the top bar, so the balance
 * is there when a price is pressed (review 2026-11-17) and when it changes. Elsewhere it would only cover the page.
 */
export function BalanceBar({
  balance,
  sticky = false,
  children,
}: {
  balance: number | null | undefined
  sticky?: boolean
  /** At the bar's right end (the rank shop's "Hogyan működnek?"). */
  children?: ReactNode
}) {
  return (
    <section
      aria-label="Egyenleged"
      // index.css puts the toasts under a sticky bar, so a purchase's toast does not cover the number it changed.
      data-sticky-balance={sticky || undefined}
      style={enterAfter(150)}
      className={cn(
        panelLook,
        // A container, so large text (rem) hides the tile and wraps the button before anything spills out sideways.
        'content-in @container flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5',
        sticky && 'sticky top-15 z-20 shadow-[0_10px_20px_rgb(0_0_0/0.5)] md:top-3',
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-raised text-soft @max-[15rem]:hidden">
          <FontAwesomeIcon icon={faCoins} className="size-4" />
        </span>
        <div className="flex min-w-0 flex-col">
          <span className="text-xs font-semibold text-faint">Egyenleged</span>
          {balance === undefined ? (
            <>
              <Skeleton className="mt-1 h-5 w-24 rounded" />
              <span className="sr-only">betöltés…</span>
            </>
          ) : balance === null ? (
            <span className="text-lg leading-6 font-extrabold text-muted-foreground">
              <NoData />
            </span>
          ) : (
            <Runes balance={balance} />
          )}
        </div>
      </div>
      {children}
    </section>
  )
}

/** The number itself: still as the page opens; a change (a purchase, a transfer) is counted through, lit gold for a moment. */
function Runes({ balance }: { balance: number }) {
  const [last, setLast] = useState({ balance, changed: false })
  if (last.balance !== balance) setLast({ balance, changed: true })
  const shown = useCountUp(balance, { startAt: balance, durationMs: 600 })

  return (
    // Keyed by the balance, so every change lights it again.
    <span
      key={balance}
      className={cn('text-lg leading-6 font-extrabold text-foreground tabular-nums', last.changed && 'balance-changed')}
    >
      {`${countFormat.format(shown)} rúna`}
    </span>
  )
}
