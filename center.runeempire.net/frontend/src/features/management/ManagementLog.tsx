import { faClockRotateLeft, faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'

import { EmptyState } from '@/components/app/EmptyState'
import { LoadMore } from '@/components/app/LoadMore'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Skeleton } from '@/components/ui/skeleton'
import { budapestClock, budapestLongDay, dateOrDash, groupByBudapestDay, isBudapestToday } from '@/lib/budapest'
import { NO_DATA } from '@/lib/noData'
import { cn } from '@/lib/utils'

import { ActionRow, ActionTarget } from './ActionRow'
import { Card, CardFooter, CardRow, LoadError } from './cards'
import { loadFailed } from './loadFailed'
import { useManagementActions, type ActionsFilters, type ManagementAction } from './logApi'
import { kindOf, newValueText } from './logKinds'
import { secondaryButtonClass, smallButtonClass } from './look'
import { ScrollX } from './ScrollX'
import { Tag } from './Tag'
import { useCompactList } from './useCompactList'

const FAILED = 'A naplót most nem sikerült betölteni.'
/** The first load's card names what failed, whatever the status (owner, 2026-12-05); the older-rows line keeps FAILED. */
const LOAD_FAILED = 'Nem sikerült betölteni a naplót.'

/**
 * The Budapest day ("2026. november 26."), "Ma · " in front for the server's today. Normal case like every small label
 * (owner, 2026-12-19) -- why: upper case with wide letter spacing read "DECEMBER 1 9." as two numbers.
 */
function dayHeading(date: Date | null, now: Date) {
  if (!date) return NO_DATA
  const long = budapestLongDay(date)
  return isBudapestToday(date, now) ? `Ma · ${long}` : long
}

/**
 * The staff log for the address's filters: the rows in one card under their day's heading. From lg a five-column grid
 * (time, manager, kind, target, values), below it the shared ActionRow (one tree, chosen by useCompactList). The
 * footer is "Régebbiek betöltése" while there are older rows, else the count of all the entries.
 */
export function ManagementLog({ filters, onClear }: { filters: ActionsFilters; onClear: () => void }) {
  const log = useManagementActions(filters)
  const compact = useCompactList()
  const actions = log.data?.pages.flatMap((page) => page.data)
  const filtered = Boolean(filters.q || filters.kind)

  if (loadFailed(log)) {
    return (
      <Card>
        <LoadError message={LOAD_FAILED} query={log} />
      </Card>
    )
  }
  // The first answer is on its way, or the previous filter had nothing: that says nothing about this one.
  if (!log.data || !actions || (actions.length === 0 && log.isPlaceholderData)) return <Skeletons />
  if (actions.length === 0) {
    return (
      <Card>
        {filtered ? (
          <EmptyState icon={faMagnifyingGlass} title="Nincs találat" text="Erre a keresésre és szűrésre egy bejegyzés sem illik.">
            <button type="button" onClick={onClear} className={secondaryButtonClass}>
              Szűrők törlése
            </button>
          </EmptyState>
        ) : (
          <EmptyState icon={faClockRotateLeft} title="Még nincs bejegyzés" text="A staff műveletei itt jelennek meg." />
        )}
      </Card>
    )
  }

  // "Today" is the first page's answer moment (the server's clock), not the visitor's.
  const now = new Date(log.data.pages[0].answeredAt)

  const days = (
    // Dimmed while the previous filter's rows stand in for the next answer (logApi keepPreviousData).
    <div className={cn('transition-opacity', !compact && 'min-w-205', log.isPlaceholderData && 'opacity-70')}>
      {groupByBudapestDay(actions, (action) => action.created_at).map((day, index) => (
        <div key={day.key}>
          <h2
            className={cn(
              'flex min-h-10 items-center bg-sidebar px-5 text-xs font-bold text-muted-foreground',
              index > 0 && 'border-t border-border',
            )}
          >
            {dayHeading(day.date, now)}
          </h2>
          <ul>
            {day.rows.map((action) => (
              // fade-in: rows mount once, so only a newly arrived row (the first answer, "Régebbiek") fades in.
              <li key={action.id} className="fade-in">{compact ? <ActionRow action={action} now={now} look={{ clockOnly: true }} /> : <Entry action={action} />}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )

  return (
    <Card aria-busy={log.isPlaceholderData}>
      {compact ? days : <ScrollX>{days}</ScrollX>}
      <CardFooter>
        {log.hasNextPage ? (
          <div className="mx-auto py-2">
            <LoadMore list={log} failed={FAILED} buttonClassName={smallButtonClass} />
          </div>
        ) : (
          `${actions.length} bejegyzés`
        )}
      </CardFooter>
    </Card>
  )
}

/** The wide row (from lg): time, manager (head and name), kind tag, target, values. */
function Entry({ action }: { action: ManagementAction }) {
  const kind = kindOf(action.action)
  return (
    <div className="grid min-h-14 grid-cols-[3rem_minmax(8.125rem,10.625rem)_8.25rem_minmax(6.875rem,9.375rem)_minmax(0,1fr)] items-center gap-x-4 border-t border-border px-5 py-2">
      <time dateTime={action.created_at} className="text-[13px] text-muted-foreground tabular-nums">
        {dateOrDash(action.created_at, budapestClock)}
      </time>
      <span className="flex min-w-0 items-center gap-2.5">
        <PlayerHead name={action.manager.name} className="size-7 shrink-0 rounded-[5px]" />
        <span className="font-bold wrap-anywhere text-foreground">{action.manager.name}</span>
      </span>
      <span className="flex min-w-0">
        {/* Wraps inside its column: an unknown kind shows its raw name ("some_new_kind"), which may be wider than the column. */}
        <Tag tone={kind.tone} className="max-w-full whitespace-normal wrap-anywhere">
          {kind.label}
        </Tag>
      </span>
      <ActionTarget action={action} className="font-bold text-foreground" />
      <Values oldValue={action.old_value} newValue={newValueText(action)} />
    </div>
  )
}

/** Both values: the old one muted, an arrow, the new one bold (del / ins without the browser's line); one: plainly; none: nothing. */
function Values({ oldValue, newValue }: { oldValue: string | null; newValue: string | null }) {
  if (oldValue && newValue) {
    return (
      <span className="text-sm wrap-anywhere text-muted-foreground">
        <del className="no-underline">{oldValue}</del> → <ins className="font-semibold text-foreground no-underline">{newValue}</ins>
      </span>
    )
  }
  const single = oldValue || newValue
  return single ? <span className="text-sm wrap-anywhere text-muted-foreground">{single}</span> : <span />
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
