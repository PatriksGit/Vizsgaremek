import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { PlayerHead } from '@/components/app/PlayerHead'
import { Skeleton } from '@/components/ui/skeleton'
import { managementPlayerPage, managementRankPage } from '@/config/nav'
import { CardRow } from '@/features/management/shared/cards'
import { RankImage } from '@/features/management/shared/RankMark'
import { Tag } from '@/features/management/shared/Tag'
import { budapestClock, budapestRecent, dateOrDash } from '@/lib/budapest'
import { cn } from '@/lib/utils'

import type { ManagementAction } from './logApi'
import { kindOf, newValueText } from './logKinds'

type ActionRowProps = {
  action: ManagementAction
  /** The server's now (the answer's answeredAt): its day reads "Ma 12:56". */
  now: Date
  /** A player's own Előzmények: the target is always that player. */
  hideTarget?: boolean
  /** Under a day band: "12:56", "09:05". */
  clockOnly?: boolean
}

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
 * 28 px head, name and kind tag, the target, the time on the right, and under them the values.
 */
export function ActionRow({ action, now, hideTarget = false, clockOnly = false }: ActionRowProps) {
  const time = dateOrDash(action.created_at, (date) => (clockOnly ? budapestClock(date) : budapestRecent(date, now)))
  return (
    <CardRow className="items-start">
      <PlayerHead name={action.manager.name} className="size-7 shrink-0 rounded-[5px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.25">
        {/* The time wraps under the rest when the row leaves the name less than 6rem (a large text size on a phone) -- why:
            beside the time the name and the tag were squeezed to a word's width and broke letter by letter. */}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <div className="flex min-w-[min(100%,6rem)] flex-1 flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="font-bold wrap-anywhere text-foreground">{action.manager.name}</span>
            <ActionKind action={action} />
            {!hideTarget && <ActionTarget action={action} />}
          </div>
          <time dateTime={action.created_at} className="shrink-0 text-[13px] whitespace-nowrap text-muted-foreground">
            {time}
          </time>
        </div>
        <ActionValues action={action} />
      </div>
    </CardRow>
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
 * What was done, as the kind's tag. It wraps inside its row or column: at a large text size it would stick out, and an
 * unknown kind shows its raw name ("some_new_kind"), one long word.
 */
export function ActionKind({ action }: { action: ManagementAction }) {
  const { tone, label } = kindOf(action.action)
  return (
    <Tag tone={tone} className="max-w-full whitespace-normal wrap-anywhere">
      {label}
    </Tag>
  )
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
 * The values: the old one muted, an arrow, the new one in the foreground colour (del / ins without the browser's line);
 * one value plainly; none: nothing. An empty string counts as no value.
 */
export function ActionValues({ action, className }: { action: ManagementAction; className?: string }) {
  const oldValue = action.old_value
  const newValue = newValueText(action)
  if (!oldValue && !newValue) return null
  return (
    <div data-slot="action-values" className={cn('text-[13px] wrap-anywhere text-muted-foreground', className)}>
      {oldValue && newValue ? (
        <>
          <del className="no-underline">{oldValue}</del> → <ins className="font-semibold text-foreground no-underline">{newValue}</ins>
        </>
      ) : (
        (oldValue || newValue)
      )}
    </div>
  )
}
