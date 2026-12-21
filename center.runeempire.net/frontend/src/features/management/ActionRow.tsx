import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Skeleton } from '@/components/ui/skeleton'
import { managementPlayerPage, managementRankPage } from '@/features/app/nav'
import { budapestClock, budapestRecent, dateOrDash } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import { CardRow } from './cards'
import type { ManagementAction } from './logApi'
import { kindOf, newValueText } from './logKinds'
import { RankImage } from './RankMark'
import { Tag } from './Tag'

/**
 * How an ActionRow is shown: without its target (a player's own Előzmények), or with the clock only under a day band
 * (`clockOnly`: budapestClock's "09:05", the form the Napló's existing tests pin, not budapestRecent's "Ma 9:05").
 */
type ActionRowLook = { hideTarget?: boolean; clockOnly?: boolean }

/**
 * A link in a staff-log row: the text's own size, so it stays on the manager's line; below md an invisible ::after makes
 * the tap area at least 44 px -- why: a 44 px tall link pushed the line down, away from the head beside it.
 */
const targetLinkClass = cn(
  'relative inline-flex items-center rounded-sm transition-colors hover:text-primary max-md:after:absolute max-md:after:-inset-x-2.5 max-md:after:-inset-y-3',
  focusRing,
)

/**
 * One staff-log entry as the canvas draws it (the Áttekintés, the player's Előzmények, the phone Napló): the manager's
 * 28 px head, name and kind tag, the target, the time on the right ("Ma 12:56" on the server's today, `now` being the
 * answer's answeredAt; `look.clockOnly`: "12:56", "09:05"), and under them the values.
 */
export function ActionRow({ action, now, look = {} }: { action: ManagementAction; now: Date; look?: ActionRowLook }) {
  const kind = kindOf(action.action)
  const time = dateOrDash(action.created_at, (date) => (look.clockOnly ? budapestClock(date) : budapestRecent(date, now)))
  return (
    <div className="flex items-start gap-3 border-t border-border px-5 py-3.5">
      <PlayerHead name={action.manager.name} className="size-7 shrink-0 rounded-[5px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.25">
        {/* The time wraps under the rest when the row leaves the name less than 6rem (a large text size on a phone) -- why:
            beside the time the name and the tag were squeezed to a word's width and broke letter by letter. */}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <div className="flex min-w-[min(100%,6rem)] flex-1 flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="font-bold wrap-anywhere text-foreground">{action.manager.name}</span>
            {/* max-w-full + whitespace-normal: at a large text size a tag wider than the row wraps instead of sticking out;
                wrap-anywhere: so does one long word (an unknown kind's raw name). */}
            <Tag tone={kind.tone} className="max-w-full whitespace-normal wrap-anywhere">
              {kind.label}
            </Tag>
            {!look.hideTarget && <ActionTarget action={action} />}
          </div>
          <time dateTime={action.created_at} className="shrink-0 text-[13px] whitespace-nowrap text-muted-foreground">
            {time}
          </time>
        </div>
        <ActionValues oldValue={action.old_value} newValue={newValueText(action)} />
      </div>
    </div>
  )
}

/** Entries on their way: the head and two lines each, as tall as an entry with its values. */
export function ActionRowSkeletons({ rows }: { rows: number }) {
  return Array.from({ length: rows }, (_, row) => (
    <CardRow key={row} aria-hidden="true" className="items-start">
      <Skeleton className="size-7 shrink-0 rounded-[5px]" />
      <div className="flex flex-1 flex-col gap-1.25">
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-4.75 w-1/2" />
      </div>
    </CardRow>
  ))
}

/**
 * Whom or what the entry changed: a rank as its prefix image inside the link to its page (named by the rank; the
 * group's name until the shop's list is in or without an image), a deleted rank as plain text (its page is gone), a
 * player as the name linking to the player's page.
 */
export function ActionTarget({ action, className }: { action: ManagementAction; className?: string }) {
  const { target } = action
  if (target.type === 'rank' && action.action === 'rank_deleted') {
    return <span className={cn('font-semibold wrap-anywhere text-soft', className)}>{target.name}</span>
  }
  if (target.type === 'rank') {
    return (
      <Link to={managementRankPage(target.name)} className={cn(targetLinkClass, 'min-w-0 font-semibold wrap-anywhere text-soft', className)}>
        <RankImage group={target.name} />
      </Link>
    )
  }
  return (
    <Link to={managementPlayerPage(target.name)} className={cn(targetLinkClass, 'font-semibold wrap-anywhere text-soft', className)}>
      {target.name}
    </Link>
  )
}

/**
 * The values line: the old one muted, an arrow, the new one in the foreground colour; one value plainly; none: no line.
 * An empty string counts as no value.
 */
function ActionValues({ oldValue, newValue }: { oldValue: string | null; newValue: string | null }) {
  if (!oldValue && !newValue) return null
  return (
    <div data-slot="action-values" className="text-[13px] wrap-anywhere text-muted-foreground">
      {oldValue && newValue ? (
        <>
          {oldValue} → <span className="font-semibold text-foreground">{newValue}</span>
        </>
      ) : (
        (oldValue || newValue)
      )}
    </div>
  )
}
