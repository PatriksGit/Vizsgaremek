import { faCoins } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { NoData } from '@/components/app/NoData'
import { panelLook } from '@/components/app/Panel'
import { Skeleton } from '@/components/ui/skeleton'
import { countFormat } from '@/lib/budapest'
import { enterAfter } from '@/lib/motion'
import { cn } from '@/lib/utils'

/**
 * The player's runes above the rank cards (owner, 2026-11-17: every button
 * carries a price, so the balance is in view too) and above the Napló. No top-up link: rune buying
 * is hidden until there is a company (owner, 2026-11-22).
 * undefined while the stats load (a skeleton), null when they cannot be read (a dash).
 * `sticky` (the rank shop): on phones it stays under the top bar while the cards scroll, so the balance
 * is in view when a price is tapped (review 2026-11-17). Elsewhere it would only cover the page.
 */
export function BalanceBar({ balance, sticky = false }: { balance: number | null | undefined; sticky?: boolean }) {
  return (
    <section
      aria-label="Egyenleged"
      style={enterAfter(150)}
      className={cn(
        panelLook,
        'content-in flex items-center px-4 py-3 md:px-5',
        sticky && 'max-md:sticky max-md:top-15 max-md:z-20 max-md:shadow-[0_10px_20px_rgb(0_0_0/0.5)]',
      )}
    >
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-lg bg-raised text-soft">
          <FontAwesomeIcon icon={faCoins} className="size-4" />
        </span>
        <div className="flex flex-col">
          <span className="text-xs font-semibold text-faint">Egyenleged</span>
          {balance === undefined ? (
            <>
              <Skeleton className="mt-1 h-5 w-24 rounded" />
              <span className="sr-only">betöltés…</span>
            </>
          ) : balance === null ? (
            <span className="text-lg leading-tight font-extrabold text-muted-foreground">
              <NoData />
            </span>
          ) : (
            <span className="text-lg leading-tight font-extrabold text-foreground">{countFormat.format(balance)} rúna</span>
          )}
        </div>
      </div>
    </section>
  )
}
