import { LoadMore } from '@/components/app/LoadMore'
import { useLastError } from '@/hooks/useLastError'
import { formMessage } from '@/lib/api'

import { ActionRow, ActionRowSkeletons } from './ActionRow'
import { Card, CardRow, LoadError } from './cards'
import { useManagementActions } from './logApi'
import { smallButtonClass } from './look'

/**
 * Előzmények (artboards Adatlap, AdatlapAktiv): the staff log entries about this player, newest first, 25 at a time
 * ("Több"), each the Napló's row without its target (it is this player). `now` is the player answer's moment, so
 * "Ma 12:56" is the server's day. A staff action on the page invalidates every Napló query, so a new entry shows here too.
 */
export function PlayerHistoryCard({ name, now }: { name: string; now: Date }) {
  const log = useManagementActions({ player: name })
  const error = useLastError(log)
  const actions = log.data?.pages.flatMap((page) => page.data)

  return (
    <Card title="Előzmények">
      {!actions && !log.isFetched && (
        <div aria-busy="true">
          <span className="sr-only">Betöltés…</span>
          <ActionRowSkeletons rows={2} />
        </div>
      )}
      {!actions && log.isFetched && (
        <div className="border-t border-border">
          <LoadError message={formMessage(error, 'Az előzményeket most nem sikerült betölteni.')} query={log} />
        </div>
      )}
      {actions?.length === 0 && <CardRow className="py-4 text-muted-foreground">Még nincs előzmény.</CardRow>}
      {actions && actions.length > 0 && (
        <ul aria-label="Előzmények">
          {actions.map((action) => (
            <li key={action.id}>
              <ActionRow action={action} now={now} look={{ hideTarget: true }} />
            </li>
          ))}
        </ul>
      )}
      {log.hasNextPage && (
        <CardRow className="justify-center">
          <LoadMore list={log} label="Több" failed="Az előzményeket most nem sikerült betölteni." buttonClassName={smallButtonClass} />
        </CardRow>
      )}
    </Card>
  )
}
