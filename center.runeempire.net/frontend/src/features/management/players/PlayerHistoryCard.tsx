import { LoadMore } from '@/components/app/LoadMore'
import { ActionRow, ActionRowSkeletons } from '@/features/management/log/ActionRow'
import { useManagementActions } from '@/features/management/log/logApi'
import { Card, CardRow, LoadError } from '@/features/management/shared/cards'
import { smallButtonClass } from '@/features/management/shared/look'

const FAILED = 'Az előzményeket most nem sikerült betölteni.'

/**
 * Előzmények (artboards Adatlap, AdatlapAktiv): the staff log entries about this player, newest first, 25 at a time
 * ("Több"), each the Napló's row without its target (it is this player). `now` is the player answer's moment, so
 * "Ma 12:56" is the server's day. A staff action on the page invalidates every Napló query, so a new entry shows here too.
 */
export function PlayerHistoryCard({ name, now }: { name: string; now: Date }) {
  const log = useManagementActions({ player: name })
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
          <LoadError message={FAILED} query={log} />
        </div>
      )}
      {actions?.length === 0 && <CardRow className="py-4 text-muted-foreground">Még nincs előzmény.</CardRow>}
      {actions && actions.length > 0 && (
        <ul aria-label="Előzmények">
          {actions.map((action) => (
            <li key={action.id}>
              <ActionRow action={action} now={now} hideTarget />
            </li>
          ))}
        </ul>
      )}
      {log.hasNextPage && (
        <CardRow className="justify-center">
          <LoadMore list={log} label="Több" failed={FAILED} buttonClassName={smallButtonClass} />
        </CardRow>
      )}
    </Card>
  )
}
