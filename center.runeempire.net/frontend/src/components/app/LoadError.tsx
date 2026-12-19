import { faRotateRight, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { UseInfiniteQueryResult } from '@tanstack/react-query'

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
        className={cn('data-disabled:opacity-50', buttonClassName)}
      >
        {list.isFetchingNextPage ? 'Betöltés…' : label}
      </Button>
      {list.isFetchNextPageError && (
        <p role="alert" className="text-center text-[13px] font-medium text-danger">
          {formMessage(list.error, failed)}
        </p>
      )}
    </div>
  )
}

/**
 * A page part that could not be loaded: the warning tile, the message (the alert) and "Újrapróbálás" while a retry is
 * possible. Centred in its card like EmptyState. The button keeps the keyboard focus while it asks again.
 */
export function LoadError({
  message,
  onRetry,
  retrying = false,
  buttonClassName,
}: {
  message: string
  onRetry?: () => void
  retrying?: boolean
  /** Management's own button look; the player pages' pill by default. */
  buttonClassName?: string
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-5 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-[12px] border border-danger/30 bg-danger/10 text-danger">
        <FontAwesomeIcon icon={faTriangleExclamation} className="size-5" aria-hidden="true" />
      </span>
      <p role="alert" className="max-w-90 text-sm font-semibold text-foreground">
        {message}
      </p>
      {onRetry && (
        <Button
          variant="outline"
          size="pill"
          onClick={onRetry}
          disabled={retrying}
          focusableWhenDisabled
          className={cn('mt-1.5 data-disabled:opacity-60', buttonClassName)}
        >
          <FontAwesomeIcon icon={faRotateRight} className={cn('size-3.5', retrying && 'motion-safe:animate-spin')} aria-hidden="true" />
          Újrapróbálás
        </Button>
      )}
    </div>
  )
}
