import { PlayerHead } from '@/components/app/PlayerHead'
import { Skeleton } from '@/components/ui/skeleton'
import { useIsMobile } from '@/hooks/use-mobile'
import { formMessage } from '@/lib/api'
import { budapestClock, budapestDayKey, budapestLongDay, dateOrDash, isBudapestToday } from '@/lib/budapest'
import { useLastError } from '@/lib/lastError'
import { cn } from '@/lib/utils'

import { ActionRow, ActionTarget } from './ActionRow'
import { kindOf } from './logKinds'
import { useManagementActions, type ActionsFilters } from './logApi'
import { smallButtonClass } from './look'
import type { ManagementAction } from './playersApi'
import { Card, CardFooter, CardRow, Tag } from './ui'

const FAILED = 'A naplót most nem sikerült betölteni.'

/** A day's rows: the heading is the Budapest day upper-cased here ("2026. NOVEMBER 26."), "MA · " in front for the server's today. */
type Day = { key: string; heading: string; rows: ManagementAction[] }

function groupByDay(actions: ManagementAction[], now: Date): Day[] {
  const days: Day[] = []
  for (const action of actions) {
    const date = new Date(action.created_at)
    const key = Number.isNaN(date.getTime()) ? '' : budapestDayKey(date)
    const last = days.at(-1)
    if (last && last.key === key) {
      last.rows.push(action)
    } else {
      const long = key ? budapestLongDay(date).toLocaleUpperCase('hu-HU') : '—'
      days.push({ key, heading: key && isBudapestToday(date, now) ? `MA · ${long}` : long, rows: [action] })
    }
  }
  return days
}

/**
 * The staff log for the address's filters: the rows in one card under their day's heading. From md a five-column grid
 * (time, manager, kind, target, values), below md Task 20's ActionRow (one tree each, chosen with useIsMobile). The
 * footer is "Régebbiek betöltése" while there are older rows, else the count of all the entries.
 */
export function ManagementLog({ filters }: { filters: ActionsFilters }) {
  const log = useManagementActions(filters)
  const error = useLastError(log)
  const mobile = useIsMobile()
  const actions = log.data?.pages.flatMap((page) => page.data)
  const filtered = Boolean(filters.q || filters.kind)

  if (!actions || !log.data) {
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

  // "Today" is the first page's answer moment (the server's clock), not the visitor's.
  const now = new Date(log.data.pages[0].answeredAt)

  return (
    <Card>
      <div className={cn(!mobile && 'overflow-x-auto')}>
        <div className={cn(!mobile && 'min-w-205')}>
          {groupByDay(actions, now).map((day, index) => (
            <div key={day.key}>
              <h3
                className={cn(
                  'flex min-h-10 items-center bg-sidebar px-5 text-[11px] font-bold tracking-widest text-muted-foreground',
                  index > 0 && 'border-t border-border',
                )}
              >
                {day.heading}
              </h3>
              <ul>
                {day.rows.map((action) => (
                  <li key={action.id}>{mobile ? <ActionRow action={action} now={now} look={{ clockOnly: true }} /> : <Entry action={action} />}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <CardFooter>
        {log.hasNextPage ? (
          <div className="mx-auto flex flex-col items-center gap-2 py-2">
            <button type="button" onClick={() => void log.fetchNextPage()} disabled={log.isFetchingNextPage} className={cn(smallButtonClass, 'disabled:cursor-not-allowed disabled:text-faint')}>
              Régebbiek betöltése
            </button>
            {/* The older rows did not come (a 429, a timeout): say why; the button asks again. */}
            {log.isFetchNextPageError && (
              <p role="alert" className="text-center text-danger">
                {formMessage(log.error, FAILED)}
              </p>
            )}
          </div>
        ) : (
          `${actions.length} bejegyzés`
        )}
      </CardFooter>
    </Card>
  )
}

/** The desktop row: time, manager (head and name), kind tag, target, values. */
function Entry({ action }: { action: ManagementAction }) {
  const kind = kindOf(action.action)
  return (
    <div className="grid min-h-14 grid-cols-[48px_minmax(130px,170px)_132px_minmax(110px,150px)_minmax(0,1fr)] items-center gap-x-4 border-t border-border px-5 py-2">
      <time dateTime={action.created_at} className="text-[13px] text-muted-foreground tabular-nums">
        {dateOrDash(action.created_at, budapestClock)}
      </time>
      <span className="flex min-w-0 items-center gap-2.5">
        <PlayerHead name={action.manager.name} className="size-7 shrink-0 rounded-[5px]" />
        <span className="font-bold wrap-anywhere text-foreground">{action.manager.name}</span>
      </span>
      <span className="flex">
        <Tag tone={kind.tone}>{kind.label}</Tag>
      </span>
      <ActionTarget action={action} className="font-bold text-foreground" />
      <Values oldValue={action.old_value} newValue={action.new_value} />
    </div>
  )
}

/** Both values: the old one muted, an arrow, the new one bold (del / ins without the browser's line); one: plainly; none: nothing. */
function Values({ oldValue, newValue }: { oldValue: string | null; newValue: string | null }) {
  if (oldValue && newValue) {
    return (
      <span className="text-[13.5px] wrap-anywhere text-muted-foreground">
        <del className="no-underline">{oldValue}</del> → <ins className="font-semibold text-foreground no-underline">{newValue}</ins>
      </span>
    )
  }
  const single = oldValue || newValue
  return single ? <span className="text-[13.5px] wrap-anywhere text-muted-foreground">{single}</span> : <span />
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
