import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import type { ComponentProps, ReactNode } from 'react'
import { Link } from 'react-router'

import { EmptyState } from '@/components/app/EmptyState'
import { LoadError as SharedLoadError } from '@/components/app/LoadError'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

import { secondaryButtonClass } from './look'

/**
 * The Management pages' cards (owner, 2026-12-01; restyled from the 2026-12-03 canvas), in the site's tokens: the card
 * and its parts, the stat tile, the form's card, and what a card says when its part is not there.
 * The canvas's corners (5, 7, 8, 10, 12, 14 px) are not on the site's radius scale (--radius 4 px), so they are written out.
 */

/** The card surface: the card colour, a 1 px edge, 14 px corners; rows reach its edges, so it clips them. */
const cardLook = 'min-w-0 overflow-hidden rounded-[14px] border border-border bg-card'

/**
 * A card: no padding of its own (its header, rows and footer bring theirs). `title` gives it the canvas's header row.
 */
export function Card({ title, children, className, ...props }: Omit<ComponentProps<'section'>, 'title'> & { title?: string }) {
  return (
    <section className={cn(cardLook, className)} {...props}>
      {title && <CardHeader title={title} />}
      {children}
    </section>
  )
}

/**
 * A list-like card's header row (the Áttekintés, the player page, the Napló): 56 px, the title in Manrope 15 px bold, an
 * optional action (a link, a button) on the right. A form's card is FormCard.
 */
export function CardHeader({ title, action }: { title: ReactNode; action?: ReactNode }) {
  return (
    <div className={cn('flex min-h-14 items-center justify-between gap-3 pl-5', action ? 'pr-3' : 'pr-5')}>
      <h2 className="text-[15px] font-bold text-foreground">{title}</h2>
      {action}
    </div>
  )
}

/** One row of a card, with the hairline above it. */
export function CardRow({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex items-center gap-3 border-t border-border px-5 py-3.5', className)} {...props} />
}

/** The quiet count line under a table ("16 játékos"). */
export function CardFooter({ children }: { children: ReactNode }) {
  return <div className="flex min-h-12 items-center border-t border-border px-5 py-2 text-[13px] text-muted-foreground">{children}</div>
}

/**
 * A small stat card (the player page's four tiles, the overview's server numbers): the label, the value 17 px bold with
 * an optional muted text beside it (`aside`: "dec. 28-ig") and an optional icon button at the right (`action`), and an
 * optional quiet line under them (`hint`).
 */
export function StatTile({
  label,
  children,
  hint,
  aside,
  action,
}: {
  label: ReactNode
  children: ReactNode
  hint?: ReactNode
  aside?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className={cn(cardLook, 'flex flex-col gap-1.5 py-4 pl-5', action ? 'pr-3.5' : 'pr-5')}>
      {/* Balanced, or "Fiókok azonos IP-ről" broke at its hyphen on a 360 px phone. */}
      <span className="text-[13px] font-medium text-balance text-muted-foreground">{label}</span>
      {/* With a button the value side shrinks (its FitLine) before the button would drop under the number. */}
      {/* Phones: as tall as a row with a button, so the values of two tiles side by side are on one line. */}
      <div className={cn('flex min-w-0 items-center justify-between gap-x-2 gap-y-1 max-md:min-h-9', !action && 'flex-wrap')}>
        <div className={cn('flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1', action && 'flex-1')}>
          <div className="min-w-0 text-lg leading-tight font-bold wrap-anywhere text-foreground">{children}</div>
          {aside && <span className="text-[13px] font-medium text-muted-foreground">{aside}</span>}
        </div>
        {/* -my-1: a button does not make the tile taller than its neighbours. */}
        {action && <div className="-my-1 shrink-0">{action}</div>}
      </div>
      {hint && <div className="text-[13px] text-muted-foreground">{hint}</div>}
    </div>
  )
}

/**
 * A form's card (the rank editor's "Alapadatok", "Ár és elérhetőség", "Képek", "Mit kap a játékos?"): 20 px padding,
 * 28 px between its parts and under the last one, so a FieldError under any of them has its room; the title an h2 inside it
 * (no 56 px header row). It grows to its grid cell (flex-1 parts).
 */
export function FormCard({ title, children, className }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn(cardLook, 'flex flex-col', className)}>
      <div className="flex flex-1 flex-col gap-7 p-5 pb-7">
        <h2 className="-mb-2 text-[15px] font-bold text-foreground">{title}</h2>
        {children}
      </div>
    </section>
  )
}

/** The site's LoadError with Management's button. */
export function LoadError(props: Omit<ComponentProps<typeof SharedLoadError>, 'buttonClassName'>) {
  return <SharedLoadError {...props} buttonClassName={secondaryButtonClass} />
}

/** A filtered list's empty answer: why nothing is there, and the button that clears the search and the filters. */
export function NoMatch({ text, onClear }: { text: ReactNode; onClear: () => void }) {
  return (
    <EmptyState icon={faMagnifyingGlass} title="Nincs találat" text={text}>
      <button type="button" onClick={onClear} className={secondaryButtonClass}>
        Szűrők törlése
      </button>
    </EmptyState>
  )
}

/** The card of an address that names nothing (a 404): the sentence and the way back to the list. */
export function NotFoundCard({ text, to, label }: { text: string; to: string; label: string }) {
  return (
    <Card className="flex flex-col items-center gap-4 p-8 text-center">
      <p className="text-muted-foreground">{text}</p>
      {/* The label may wrap (a large text size): one nowrap line ran past both edges of a phone's card. */}
      <Link
        to={to}
        onClick={blurAfterPointerClick}
        className={cn(secondaryButtonClass, 'h-auto min-h-11 max-w-full py-2 whitespace-normal text-balance')}
      >
        {label}
      </Link>
    </Card>
  )
}
