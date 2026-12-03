import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Skeleton } from '@/components/ui/skeleton'
import { managementPlayerPage, managementRankPage } from '@/features/app/nav'
import { formMessage } from '@/lib/api'
import { budapestClock, budapestDayKey, budapestLongDay, dateOrDash } from '@/lib/budapest'
import { useLastError } from '@/lib/lastError'
import { cn } from '@/lib/utils'

import { kindOf } from './logKinds'
import { useManagementActions, type ActionsFilters } from './logApi'
import type { ManagementAction } from './playersApi'
import { Card, CardRow, Tag } from './ui'

const FAILED = 'A naplót most nem sikerült betölteni.'

/** A day's rows: the heading text is the Budapest day, upper-cased here so the text itself reads "2026. NOVEMBER 26.". */
type Day = { key: string; heading: string; rows: ManagementAction[] }

function groupByDay(actions: ManagementAction[]): Day[] {
  const days: Day[] = []
  for (const action of actions) {
    const date = new Date(action.created_at)
    const key = Number.isNaN(date.getTime()) ? '' : budapestDayKey(date)
    const last = days.at(-1)
    if (last && last.key === key) {
      last.rows.push(action)
    } else {
      days.push({ key, heading: key ? budapestLongDay(date).toLocaleUpperCase('hu-HU') : '—', rows: [action] })
    }
  }
  return days
}

/** The staff log for the address's filters: the rows in one card under their day's heading, "Régebbiek betöltése" while there are older ones. */
export function ManagementLog({ filters }: { filters: ActionsFilters }) {
  const log = useManagementActions(filters)
  const error = useLastError(log)
  const actions = log.data?.pages.flatMap((page) => page.data)
  const filtered = Boolean(filters.q || filters.kind)

  if (!actions) {
    return log.isFetched ? (
      <p role="alert" className="text-center text-muted-foreground">
        {formMessage(error, FAILED)}
      </p>
    ) : (
      <Skeletons />
    )
  }
  if (actions.length === 0) {
    return <p className="text-center text-muted-foreground">{filtered ? 'Nincs találat.' : 'Még nincs bejegyzés.'}</p>
  }

  return (
    <Card>
      {groupByDay(actions).map((day, index) => (
        <div key={day.key}>
          <h3 className={cn('bg-sunken px-5 py-2.5 text-xs font-extrabold tracking-wider text-muted-foreground', index > 0 && 'border-t border-border')}>
            {day.heading}
          </h3>
          <ul>
            {day.rows.map((action) => (
              <Entry key={action.id} action={action} />
            ))}
          </ul>
        </div>
      ))}
      {log.hasNextPage && (
        <div className="flex justify-center border-t border-border px-5 py-3.5">
          <button
            type="button"
            onClick={() => void log.fetchNextPage()}
            disabled={log.isFetchingNextPage}
            className={cn(
              'min-h-10 cursor-pointer rounded-lg border border-line bg-raised px-3.5 font-bold text-foreground transition-colors hover:bg-sunken disabled:cursor-not-allowed disabled:text-faint max-md:min-h-11',
              focusRing,
            )}
          >
            Régebbiek betöltése
          </button>
        </div>
      )}
    </Card>
  )
}

function Entry({ action }: { action: ManagementAction }) {
  const kind = kindOf(action.action)
  const { target } = action
  const linkClass = cn('rounded-sm font-bold text-foreground hover:text-primary max-md:inline-flex max-md:min-h-11 max-md:items-center', focusRing)
  return (
    <li>
      <CardRow className="flex-wrap gap-x-3.5 gap-y-1.5">
        <span className="w-12 shrink-0 text-muted-foreground tabular-nums">{dateOrDash(action.created_at, budapestClock)}</span>
        <span className="inline-flex items-center gap-2 font-semibold text-foreground">
          <PlayerHead name={action.manager.name} className="size-6 shrink-0 rounded-sm" />
          {action.manager.name}
        </span>
        <Tag className={cn('text-xs font-bold', kind.tone)}>{kind.label}</Tag>
        <span className="min-w-0 flex-[1_1_20rem] text-soft [overflow-wrap:anywhere]">
          {action.action === 'rank_deleted' ? (
            <span className="mr-2.5 font-bold text-foreground">{target.name}</span>
          ) : (
            <Link
              to={target.type === 'player' ? managementPlayerPage(target.name) : managementRankPage(target.name)}
              className={cn(linkClass, 'mr-2.5')}
            >
              {target.name}
            </Link>
          )}
          <Values oldValue={action.old_value} newValue={action.new_value} />
        </span>
      </CardRow>
    </li>
  )
}

/** Both values: the old one struck through, an arrow, the new one highlighted; one: plainly; none: nothing. */
function Values({ oldValue, newValue }: { oldValue: string | null; newValue: string | null }) {
  if (oldValue && newValue) {
    return (
      <>
        <del className="text-muted-foreground">{oldValue}</del> → <ins className="text-foreground no-underline">{newValue}</ins>
      </>
    )
  }
  const single = oldValue ?? newValue
  return single ? <span>{single}</span> : null
}

function Skeletons() {
  return (
    <Card>
      <p className="sr-only">Betöltés…</p>
      {[0, 1, 2, 3].map((row) => (
        <CardRow key={row} aria-hidden="true">
          <Skeleton className="h-4 w-10" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-4 w-40" />
        </CardRow>
      ))}
    </Card>
  )
}
