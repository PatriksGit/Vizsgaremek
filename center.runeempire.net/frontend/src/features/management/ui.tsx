import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ComponentProps, MouseEventHandler, ReactNode } from 'react'
import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { LoadError as SharedLoadError } from '@/components/app/LoadError'
import { Pill } from '@/components/app/Pill'
import { cn } from '@/lib/utils'

import { boxedInputClass, fieldBoxClass, secondaryButtonClass, tagToneClass, type TagTone } from './look'

/**
 * The Management canvas's shared parts (owner, 2026-12-01; restyled from the 2026-12-03 canvas), in the site's tokens:
 * cards, labels and controls. The page's header is PageHeader.tsx, a rank's look RankMark.tsx, the popups dialogs.tsx,
 * the wide tables' box ScrollX.tsx. Components only: the class constants live in look.ts (the react-refresh lint rule).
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
  return <div className="flex min-h-12 items-center border-t border-border px-5 text-[13px] text-muted-foreground">{children}</div>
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
      <span className="text-[13px] font-medium text-muted-foreground">{label}</span>
      {/* With a button the value side shrinks (its FitLine) before the button would drop under the number. */}
      <div className={cn('flex min-w-0 items-center justify-between gap-x-2 gap-y-1', !action && 'flex-wrap')}>
        <div className={cn('flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1', action && 'flex-1')}>
          <div className="min-w-0 text-lg leading-tight font-bold wrap-anywhere text-foreground">{children}</div>
          {aside && <span className="text-[13px] font-medium text-muted-foreground">{aside}</span>}
        </div>
        {action}
      </div>
      {hint && <div className="text-[13px] text-muted-foreground">{hint}</div>}
    </div>
  )
}

/**
 * A form's card (the rank editor's "Alapadatok", "Ár és elérhetőség", "Képek", "Mit kap a játékos?"): 20 px padding,
 * 18 px between its parts, the title an h2 inside it (no 56 px header row). It grows to its grid cell (flex-1 parts).
 */
export function FormCard({ title, children, className }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn(cardLook, 'flex flex-col', className)}>
      <div className="flex flex-1 flex-col gap-7 p-5">
        <h2 className="-mb-2 text-[15px] font-bold text-foreground">{title}</h2>
        {children}
      </div>
    </section>
  )
}

/**
 * The canvas's bordered 24 px label (Pill stays the one small label underneath). ok: "Online", the "-13%" badge;
 * danger: "Zárolva", an in-force punishment's "Aktív"; neutral: "Offline", "Lejárt", counts, the staff-log kinds;
 * gold: "E-mail csere", a season date. A rank ("Manager", "Admin+") is a RankTag. Without a tone the caller colours it
 * (the edge stays transparent unless the caller sets one).
 */
export function Tag({ tone, className, ...props }: ComponentProps<'span'> & { tone?: TagTone }) {
  return (
    <Pill
      className={cn(
        'min-h-6 rounded-[7px] border border-transparent px-2.25 whitespace-nowrap',
        tone && tagToneClass[tone],
        className,
      )}
      {...props}
    />
  )
}

const DOT_TONES = { ok: 'bg-ok', off: 'bg-faint' } as const

/** A status dot: online / on, or off. Decoration: the text beside it says the same. */
export function Dot({ tone }: { tone: keyof typeof DOT_TONES }) {
  return <span aria-hidden="true" className={cn('inline-block size-2 shrink-0 rounded-full', DOT_TONES[tone])} />
}

/** The site's LoadError with Management's button. */
export function LoadError(props: Omit<ComponentProps<typeof SharedLoadError>, 'buttonClassName'>) {
  return <SharedLoadError {...props} buttonClassName={secondaryButtonClass} />
}

/**
 * The canvas's two-part switch, kept a real radio group (the site's rule: radios stay radios): a fieldset named by its
 * visually hidden legend, one radio per part, the chosen part gold-tinted. The keys are the browser's own radio-group
 * keys (no handler here). A label may hold more than text (a colour swatch). Both parts share one row at any width
 * (basis-0 grow: equal widths, their text wraps instead). `disabled` goes on each radio too: a radio under a disabled fieldset still
 * reports `disabled` false.
 */
export function Segmented<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  disabled,
}: {
  legend: string
  name: string
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (value: T) => void
  disabled?: boolean
}) {
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className="flex gap-1 rounded-[12px] border border-field-line bg-background p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-10 min-w-0 grow basis-0 cursor-pointer flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-[8px] border border-transparent px-3 py-1.5 text-center text-sm leading-tight font-bold text-soft transition-colors select-none hover:text-foreground has-checked:border-primary/30 has-checked:bg-primary/10 has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-primary/60 has-disabled:cursor-default has-disabled:opacity-60 max-md:min-h-11"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              disabled={disabled}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** The icon button's drawn squares: 32 px (a tile's "Fiókok megnyitása"), 40 px (a row's copy), 44 px; always 44 below md. */
const ICON_BUTTON_SIZES = { sm: 'size-8', md: 'size-10', lg: 'size-11' } as const

function iconButtonLook(size: keyof typeof ICON_BUTTON_SIZES) {
  return cn(
    'grid shrink-0 cursor-pointer place-items-center rounded-[8px] border border-line bg-raised text-foreground transition-colors hover:text-primary disabled:cursor-default disabled:opacity-60 max-md:size-11',
    ICON_BUTTON_SIZES[size],
    focusRing,
  )
}

/**
 * A square icon-only button, named by `label` (aria-label) and shown as its tooltip (title). `size` sm / md / lg is
 * 32 / 40 / 44 px from md (md by default); below md always 44 px.
 */
export function IconButton({
  icon,
  label,
  size = 'md',
  className,
  type = 'button',
  ...props
}: Omit<ComponentProps<'button'>, 'children'> & { icon: IconDefinition; label: string; size?: keyof typeof ICON_BUTTON_SIZES }) {
  return (
    <button type={type} aria-label={label} title={label} className={cn(iconButtonLook(size), className)} {...props}>
      <FontAwesomeIcon icon={icon} className="size-4.5" aria-hidden="true" />
    </button>
  )
}

/** IconButton's link twin (a router link, e.g. the ranks list's pencil): the same look, sizes and naming. */
export function IconLink({
  icon,
  label,
  to,
  size = 'md',
  className,
  onClick,
}: {
  icon: IconDefinition
  label: string
  to: string
  size?: keyof typeof ICON_BUTTON_SIZES
  className?: string
  onClick?: MouseEventHandler<HTMLAnchorElement>
}) {
  return (
    <Link to={to} aria-label={label} title={label} onClick={onClick} className={cn(iconButtonLook(size), className)}>
      <FontAwesomeIcon icon={icon} className="size-4.5" aria-hidden="true" />
    </Link>
  )
}

/** The search field of the players page and the Napló: the magnifier inside, 44 px, 16 px text on phones. */
export function SearchBox({
  label,
  placeholder,
  value,
  onChange,
  describedBy,
  maxLength,
}: {
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  describedBy?: string
  maxLength?: number
}) {
  return (
    <label className={cn(fieldBoxClass, 'w-auto bg-card text-muted-foreground')}>
      <FontAwesomeIcon icon={faMagnifyingGlass} className="size-4 shrink-0" aria-hidden="true" />
      <input
        type="search"
        aria-label={label}
        aria-describedby={describedBy}
        maxLength={maxLength}
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={boxedInputClass}
      />
    </label>
  )
}
