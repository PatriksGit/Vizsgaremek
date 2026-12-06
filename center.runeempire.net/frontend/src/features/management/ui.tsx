import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faArrowLeft, faMagnifyingGlass, faRotateRight, faTriangleExclamation, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useRef, useState, type ComponentProps, type MouseEventHandler, type ReactNode } from 'react'
import { Link } from 'react-router'

import { focusRing } from '@/components/app/interactive'
import { Pill } from '@/components/app/Pill'
import { rankColor } from '@/components/app/rankColor'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { site } from '@/config/site'
import { MANAGEMENT_NAV } from '@/features/app/nav'
import { blurAfterPointerClick } from '@/lib/focus'
import { cn } from '@/lib/utils'

import { dangerButtonClass, goldButtonClass, secondaryButtonClass, tagToneClass, type TagTone } from './look'
import { useRankLooks } from './rankLooks'

/**
 * The Management canvas's shared parts (owner, 2026-12-01; restyled from the 2026-12-03 canvas), in the site's tokens.
 * Components only: the class constants live in look.ts, the hook in rankLooks.ts (the react-refresh lint rule).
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
 * A stat card. `lg` (the Áttekintés): 20 px padding, the value 36 px bold and tight, an optional quiet line under it
 * (13 px; its room is kept when empty, so tiles side by side line up). `sm` (the player page's four tiles): 16/20 px
 * padding, the value 17 px bold with an optional muted side text beside it (`aside`: "dec. 28-ig"). Both: the label
 * 13 px medium muted (a node, so it may carry a status dot) and an optional icon button right of the value.
 * `bare` drops the card surface (edge, colour, corners) and keeps the padding and type: a number inside a Card (the
 * Játékosok card's header), where a tile's own card would nest a card in a card.
 */
export function StatTile({
  size,
  bare = false,
  label,
  children,
  hint,
  aside,
  action,
  className,
}: {
  size: 'lg' | 'sm'
  bare?: boolean
  label: ReactNode
  children: ReactNode
  hint?: ReactNode
  aside?: ReactNode
  action?: ReactNode
  className?: string
}) {
  const large = size === 'lg'
  return (
    <div
      className={cn(
        bare ? 'min-w-0' : cardLook,
        'flex flex-col',
        large ? 'p-5' : cn('gap-1.5 py-4 pl-5', action ? 'pr-3.5' : 'pr-5'),
        className,
      )}
    >
      <span className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground">{label}</span>
      <div className={cn('flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1', large && 'mt-2')}>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <div
            className={cn(
              'min-w-0 font-bold wrap-anywhere text-foreground',
              large ? '-ml-px text-4xl leading-[1.1] tracking-tight' : 'text-[17px] leading-tight',
            )}
          >
            {children}
          </div>
          {aside && <span className="text-[13px] font-medium text-muted-foreground">{aside}</span>}
        </div>
        {action}
      </div>
      {large ? (
        <div className="mt-1.5 min-h-4.75 text-[13px] text-muted-foreground">{hint}</div>
      ) : (
        hint && <div className="text-[13px] text-muted-foreground">{hint}</div>
      )}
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
      <div className="flex flex-1 flex-col gap-4.5 p-5">
        <h2 className="text-[15px] font-bold text-foreground">{title}</h2>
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

/**
 * A rank as a label ("Manager", "Admin+", "Caster"): its own colour on a 14% tint of it, with a 1 px edge in a stronger
 * (30%) tint of it; without a colour the neutral tag. The players table and the player page's header.
 */
export function RankTag({ rank, className }: { rank: { name: string; color: string | null }; className?: string }) {
  const tint = rank.color
    ? {
        ...rankColor(rank.color),
        backgroundColor: `color-mix(in srgb, ${rank.color} 14%, transparent)`,
        borderColor: `color-mix(in srgb, ${rank.color} 30%, transparent)`,
      }
    : undefined
  return (
    <Tag tone={tint ? undefined : 'neutral'} style={tint} className={className}>
      {rank.name}
    </Tag>
  )
}

const DOT_TONES = { ok: 'bg-ok', off: 'bg-faint' } as const

/** A status dot: online / on, or off. Decoration: the text beside it says the same. */
export function Dot({ tone }: { tone: keyof typeof DOT_TONES }) {
  return <span aria-hidden="true" className={cn('inline-block size-2 shrink-0 rounded-full', DOT_TONES[tone])} />
}

/** The page's <title> ("<page> | Management | RuneEmpire") alone: for a page whose visible h1 is its own (the player's name). */
export function DocTitle({ title }: { title: string }) {
  return <title>{`${title} | ${MANAGEMENT_NAV.label} | ${site.name}`}</title>
}

/** The header's way back: a quiet arrow link, 44 px tall to tap. */
export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      onClick={blurAfterPointerClick}
      className={cn(
        'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-sm text-[13.5px] font-semibold text-muted-foreground transition-colors hover:text-foreground [&:hover_svg]:-translate-x-0.5',
        focusRing,
      )}
    >
      <FontAwesomeIcon icon={faArrowLeft} className="size-3.5 transition-transform duration-150" aria-hidden="true" />
      {label}
    </Link>
  )
}

/**
 * The page's visible header (owner, 2026-12-04, the "vékony fejléc": the icon rail no longer names the page): the
 * <title>, an optional way back ("← Gazdaság /") and the h1 in the heading serif. `heading` replaces the h1's visible
 * content when it shows more than the title (a rank's prefix image before its name); the h1 is then named by `title`.
 */
export function PageHeader({ title, heading, back }: { title: string; heading?: ReactNode; back?: { to: string; label: string } }) {
  return (
    <header className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <DocTitle title={title} />
      {back && (
        <>
          <BackLink to={back.to} label={back.label} />
          <span aria-hidden="true" className="text-faint">
            /
          </span>
        </>
      )}
      <h1
        aria-label={heading ? title : undefined}
        className="flex min-w-0 items-center gap-3 font-heading text-2xl leading-tight wrap-anywhere text-foreground md:text-[28px]"
      >
        {heading ?? title}
      </h1>
    </header>
  )
}

/**
 * A page part that could not be loaded: the warning tile, the message (the alert) and "Újrapróbálás" while a retry is
 * possible (disabled while it is on its way). Centred in its card like EmptyState.
 */
export function LoadError({ message, onRetry, retrying }: { message: string; onRetry?: () => void; retrying?: boolean }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-5 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-[12px] border border-danger/30 bg-danger/10 text-danger">
        <FontAwesomeIcon icon={faTriangleExclamation} className="size-5" aria-hidden="true" />
      </span>
      <p role="alert" className="max-w-90 font-semibold text-foreground">
        {message}
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry} disabled={retrying} className={cn(secondaryButtonClass, 'mt-1.5')}>
          <FontAwesomeIcon icon={faRotateRight} className={cn('size-3.5', retrying && 'animate-spin')} aria-hidden="true" />
          Újrapróbálás
        </button>
      )}
    </div>
  )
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
            className="flex min-h-10 min-w-0 grow basis-0 cursor-pointer flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-[8px] border border-transparent px-3 py-1.5 text-center text-[13.5px] leading-tight font-bold text-soft transition-colors select-none hover:text-foreground has-checked:border-primary/30 has-checked:bg-primary/10 has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-primary/60 has-disabled:cursor-default has-disabled:opacity-60 max-md:min-h-11"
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

/** The centred block of an empty list (artboard JatekosokUres): the icon tile, the title, one line, an optional action. */
export function EmptyState({ icon, title, text, children }: { icon: IconDefinition; title: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-5 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-[12px] border border-line bg-raised text-muted-foreground">
        <FontAwesomeIcon icon={icon} className="size-5" aria-hidden="true" />
      </span>
      <p className="text-base font-bold text-foreground">{title}</p>
      {text && <p className="max-w-85 text-muted-foreground">{text}</p>}
      {children && <div className="mt-1.5">{children}</div>}
    </div>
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
 * 32 / 40 / 44 px from md (md by default); below md always 44 px. The caller may change its surface (the frame's
 * logout is transparent).
 */
/**
 * A box that scrolls a wide table sideways inside a Card and fades its content out at an edge with more past it
 * (index.css .scroll-fade, from the data-more-left / data-more-right this sets on scroll and resize). From lg the
 * tables fit and nothing fades; a large browser text size or very long values can still make one scroll.
 */
export function ScrollX({ className, children }: { className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = box.current
    if (!element) return
    // Attributes, not state: a scroll re-renders nothing.
    const mark = () => {
      const past = element.scrollWidth - element.clientWidth
      element.toggleAttribute('data-more-left', element.scrollLeft > 1)
      element.toggleAttribute('data-more-right', element.scrollLeft < past - 1)
    }
    mark()
    element.addEventListener('scroll', mark, { passive: true })
    // The box (the window) and its table (rows arriving) both change what is past the edges.
    const observer = new ResizeObserver(mark)
    observer.observe(element)
    if (element.firstElementChild) observer.observe(element.firstElementChild)
    return () => {
      element.removeEventListener('scroll', mark)
      observer.disconnect()
    }
  }, [])
  return (
    <div ref={box} className={cn('scroll-fade overflow-x-auto', className)}>
      {children}
    </div>
  )
}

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

/**
 * A rank's in-game prefix image (the shop's, through useRankLooks) at a fixed 23 px height, its width following the
 * image, pixelated, named by the rank's name (so a link around it is named by the rank). Without one -- the shop sells
 * no rank for the group, the rank has no prefix image, it did not load, or the shop's list is still loading -- the
 * group's name as plain bold text (the restyle plan's interface).
 */
export function RankImage({ group, className }: { group: string; className?: string }) {
  const look = useRankLooks()(group)
  // The address that failed to load: a corrected address is tried again.
  const [broken, setBroken] = useState<string | null>(null)
  const url = look?.prefixUrl
  if (look && url && url !== broken) {
    return (
      <img
        src={url}
        alt={look.name}
        onError={() => setBroken(url)}
        className={cn('h-5.75 w-auto max-w-full shrink-0 object-contain [image-rendering:pixelated]', className)}
      />
    )
  }
  return <span className={cn('font-bold', className)}>{group}</span>
}

/**
 * A rank in the Management lists and the player header: its prefix image (the shop's, through useRankLooks; named by the
 * rank's name, pixelated, 18 px high unless the caller sizes it) when the shop has one for the group and it loads,
 * otherwise the coloured text tag in the game's colour (also while the shop's list is loading).
 */
export function RankMark({
  rank,
  className,
  tagClassName,
}: {
  rank: { group: string; name: string; color: string | null }
  className?: string
  /** For the text tag only (`className` sizes the image). */
  tagClassName?: string
}) {
  const url = useRankLooks()(rank.group)?.prefixUrl
  // The address that failed to load: a corrected address is tried again.
  const [broken, setBroken] = useState<string | null>(null)
  if (url && url !== broken) {
    return (
      <img
        src={url}
        alt={rank.name}
        onError={() => setBroken(url)}
        className={cn('h-4.5 w-auto max-w-full shrink-0 object-contain [image-rendering:pixelated]', className)}
      />
    )
  }
  return <RankTag rank={rank} className={tagClassName} />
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
    <label className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-[10px] border border-field-line bg-card px-3.5 text-muted-foreground transition-colors focus-within:border-primary/60 focus-within:ring-3 focus-within:ring-primary/20">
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
        className="h-10.5 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground md:text-sm"
      />
    </label>
  )
}

/**
 * A Management popup (`ui/dialog`; artboards AzonosIp, RangElonezet): 16 px corners, no padding or gap of its own; the
 * header row (the hairline under it) with the 20 px Fraunces title (`description` under it, or `beside` it, such as a
 * count) and the 44 px Bezárás X, then the body. `className` sets the width. No overflow class: the body's own
 * overflow-y-auto keeps a tall popup scrolling on a short phone (and clips the corners).
 */
export function PopupDialog({
  title,
  description,
  beside,
  open,
  onOpenChange,
  className,
  children,
}: {
  title: string
  description?: string
  beside?: ReactNode
  open: boolean
  onOpenChange: (open: boolean) => void
  className?: string
  children: ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className={cn('gap-0 rounded-[16px] border-line bg-card p-0 shadow-2xl', className)}>
        <div className="flex items-center justify-between gap-3 border-b border-border py-2 pr-2 pl-5">
          <div className={cn('flex min-w-0', description ? 'flex-col gap-1 py-1' : 'items-center gap-2.5')}>
            <DialogTitle className={cn(dialogTitleClass, 'leading-tight text-foreground')}>{title}</DialogTitle>
            {description && <DialogDescription className="text-[13px] wrap-anywhere text-muted-foreground">{description}</DialogDescription>}
            {beside}
          </div>
          <DialogClose aria-label="Bezárás" title="Bezárás" className={closeClass}>
            <FontAwesomeIcon icon={faXmark} aria-hidden="true" className="size-4.5" />
          </DialogClose>
        </div>
        {children}
      </DialogContent>
    </Dialog>
  )
}

const closeClass = cn(
  'grid size-11 shrink-0 cursor-pointer place-items-center rounded-[10px] text-muted-foreground transition-colors hover:bg-raised hover:text-foreground',
  focusRing,
)

/** The title of every Management dialog, popup and confirm alike. */
export const dialogTitleClass = 'font-heading text-xl font-bold wrap-anywhere'

/**
 * A "Biztosan?" confirm (`ui/alert-dialog`): the title, `description` (or `children`, a description of its own),
 * Mégse and the action's button ("<action>…" while pending). It cannot be closed while pending.
 */
export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  children,
  action,
  danger = false,
  pending,
  onConfirm,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children?: ReactNode
  action: string
  danger?: boolean
  pending: boolean
  onConfirm: () => void
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && !pending && onClose()}>
      <AlertDialogContent className="gap-4 p-6 text-left sm:max-w-115">
        <AlertDialogTitle className={dialogTitleClass}>{title}</AlertDialogTitle>
        {description && <AlertDialogDescription className="text-soft wrap-anywhere">{description}</AlertDialogDescription>}
        {children}
        <div className="flex justify-end gap-2.5">
          <AlertDialogCancel variant="outline" disabled={pending} className={secondaryButtonClass}>
            Mégse
          </AlertDialogCancel>
          <Button type="button" onClick={onConfirm} disabled={pending} className={danger ? dangerButtonClass : goldButtonClass}>
            {pending ? `${action}…` : action}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
