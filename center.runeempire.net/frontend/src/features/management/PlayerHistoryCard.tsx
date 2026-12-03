import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formMessage } from '@/lib/api'
import { budapestDayAndTime, dateOrDash } from '@/lib/budapest'
import { useLastError } from '@/lib/lastError'
import { cn } from '@/lib/utils'

import { actionText } from './actionText'
import { useManagementActions } from './logApi'
import { rowButtonClass } from './PlayerAccountCard'
import { Card, CardRow } from './ui'

/**
 * Előzmények (artboard Player): the staff log entries about this player, newest first, 25 at a time ("Több"). A staff
 * action on the page invalidates every Napló query, so a new entry shows here too.
 */
export function PlayerHistoryCard({ name }: { name: string }) {
  const log = useManagementActions({ player: name })
  const error = useLastError(log)
  const actions = log.data?.pages.flatMap((page) => page.data)

  return (
    <Card title="Előzmények">
      {!actions && !log.isFetched && (
        <div aria-busy="true">
          <span className="sr-only">Betöltés…</span>
          {[0, 1].map((row) => (
            <CardRow key={row} aria-hidden="true">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 flex-1" />
            </CardRow>
          ))}
        </div>
      )}
      {!actions && log.isFetched && (
        <CardRow role="alert" className="text-muted-foreground">
          {formMessage(error, 'Az előzményeket most nem sikerült betölteni.')}
        </CardRow>
      )}
      {actions?.length === 0 && <CardRow className="text-muted-foreground">Még nincs bejegyzés.</CardRow>}
      {actions && actions.length > 0 && (
        <ul aria-label="Előzmények">
          {actions.map((action) => (
            <li key={action.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 border-t border-border px-5 py-3.25">
              <span className="shrink-0 text-muted-foreground sm:w-40">{dateOrDash(action.created_at, budapestDayAndTime)}</span>
              <span className="min-w-0 flex-[1_1_16rem] wrap-anywhere text-foreground">{actionText(action)}</span>
            </li>
          ))}
        </ul>
      )}
      {log.hasNextPage && (
        <CardRow className="justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={() => void log.fetchNextPage()}
            disabled={log.isFetchingNextPage}
            aria-busy={log.isFetchingNextPage}
            className={cn(rowButtonClass, 'px-5')}
          >
            Több
          </Button>
        </CardRow>
      )}
    </Card>
  )
}
