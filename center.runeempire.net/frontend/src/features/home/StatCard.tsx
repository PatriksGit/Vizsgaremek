import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ReactNode } from 'react'

import { FitLine } from '@/components/app/FitLine'
import { NoData } from '@/components/app/NoData'
import { Panel, quietTileLook } from '@/components/app/Panel'
import { Skeleton } from '@/components/ui/skeleton'
import { enterAfter } from '@/lib/motion'
import { cn } from '@/lib/utils'

type StatCardProps = {
  label: string
  /** A solid Font Awesome icon, the same family as the menu's. */
  icon: IconDefinition
  /** The number or word; left out while it loads (a skeleton bar), null when it could not be loaded (a dash). */
  value?: ReactNode | null
  /** A smaller word after the value, such as "rúna" or "óra". */
  unit?: string
  /** Under the value, such as a rank's expiry. */
  children?: ReactNode
  /**
   * false: the value fits itself to the line (the punishment's tap target wraps its own FitLine). Inside the card's FitLine
   * the zoom shrank its 44 px tap height too, to 39 px at 652-700 px.
   */
  fit?: boolean
  /** When the card arrives in the page-load build-up, in milliseconds. */
  delay?: number
  className?: string
}

/** One of the overview's four numbers: the label and the value on the left, a quiet icon tile on the right. */
export function StatCard({ label, icon, value, unit, children, fit = true, delay = 0, className }: StatCardProps) {
  return (
    <Panel
      as="li"
      className={cn(
        // A container: see StatIcon.
        // The label and the value in the same two rows on every card of a row, what is under them (a pill) in its own, full width.
        'content-in @container grid grid-cols-[minmax(0,1fr)_auto] content-start items-center gap-x-3.5 gap-y-1.5 px-5 py-4 md:gap-y-2.5 md:px-6 md:py-6.25',
        className,
      )}
      style={enterAfter(delay)}
    >
      <p className="text-sm font-bold text-soft md:text-base">{label}</p>
      {/* As tall as a full-size value, whatever stands in it: a long value shrinks (FitLine), and a lower row put this card's
          label and icon out of line with the others'. */}
      <div className="col-start-1 grid min-h-6 min-w-0 grid-cols-1 items-center md:min-h-7.5">
        {value === null ? (
          <p className="text-2xl leading-none font-extrabold text-muted-foreground md:text-3xl">
            <NoData />
          </p>
        ) : value !== undefined ? (
          // One line beside the icon tile, the unit with it: a long number shrinks instead of running under the tile.
          <p className="text-2xl leading-none font-extrabold text-foreground md:text-3xl">
            {fit ? (
              <FitLine>
                {value}
                {unit && <span className="text-sm leading-none font-bold text-muted-foreground md:text-base"> {unit}</span>}
              </FitLine>
            ) : (
              value
            )}
          </p>
        ) : (
          <>
            <Skeleton className="h-6 w-20 md:h-7.5" />
            <span className="sr-only">betöltés…</span>
          </>
        )}
      </div>
      <StatIcon icon={icon} />
      {children && <div className="col-span-2 flex min-w-0">{children}</div>}
    </Panel>
  )
}

/**
 * The same quiet tile on every card: colour is kept for the values that carry a status. Gone where large browser text on a
 * phone leaves the label no room beside it.
 */
function StatIcon({ icon }: { icon: IconDefinition }) {
  return (
    <span
      aria-hidden="true"
      className={cn('col-start-2 row-span-2 row-start-1 grid size-11 shrink-0 place-items-center rounded-[10px] @max-[10rem]:hidden md:size-13 md:rounded-[14px]', quietTileLook)}
    >
      <FontAwesomeIcon icon={icon} className="size-5 md:size-5.75" />
    </span>
  )
}
