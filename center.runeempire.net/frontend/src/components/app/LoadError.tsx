import { faRotateRight, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** The next rows of a list did not come: one red line by its "more" button, which asks again. */
export function LoadMoreError({ message }: { message: string }) {
  return (
    <p role="alert" className="text-center text-[13px] font-medium text-danger">
      {message}
    </p>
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
          <FontAwesomeIcon icon={faRotateRight} className={cn('size-3.5', retrying && 'animate-spin')} aria-hidden="true" />
          Újrapróbálás
        </Button>
      )}
    </div>
  )
}
