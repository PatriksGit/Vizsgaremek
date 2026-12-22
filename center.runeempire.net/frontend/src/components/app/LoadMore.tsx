import type { UseInfiniteQueryResult } from '@tanstack/react-query'

import { ButtonLabel } from '@/components/app/ButtonLabel'
import { Button } from '@/components/ui/button'
import { formMessage } from '@/lib/api'
import { cn } from '@/lib/utils'

/**
 * The foot of a list that comes page by page: the button that asks for the older rows and, when they did not come (a
 * 429, a timeout), one red line saying why. While they load the button keeps the keyboard focus: plainly disabled it
 * would drop it, back to the top of the page.
 */
export function LoadMore({
  list,
  label = 'Régebbiek betöltése',
  failed,
  buttonClassName,
}: {
  list: Pick<UseInfiniteQueryResult, 'fetchNextPage' | 'isFetching' | 'isFetchingNextPage' | 'isFetchNextPageError' | 'isPlaceholderData' | 'error'>
  label?: string
  /** For a failure without a text of its own. */
  failed?: string
  /** Management's own button look; the player pages' pill by default. */
  buttonClassName?: string
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      <Button
        variant="outline"
        size="pill"
        onClick={() => void list.fetchNextPage()}
        // isFetching: pressed during a refresh, it would cancel that and keep the old first page.
        disabled={list.isFetching || list.isPlaceholderData}
        focusableWhenDisabled
        // With large browser text on a phone its words wrap: on one line it pushed the page sideways.
        className={cn(buttonClassName, 'h-auto min-h-10 max-w-full py-1.5 whitespace-normal')}
      >
        <ButtonLabel text={label} busyText="Betöltés…" busy={list.isFetchingNextPage} />
      </Button>
      {list.isFetchNextPageError && (
        <p role="alert" className="text-center text-[13px] font-medium text-danger">
          {formMessage(list.error, failed)}
        </p>
      )}
    </div>
  )
}
