import { focusRing } from '@/components/app/interactive'
import { cn } from '@/lib/utils'

/**
 * The class names the Management pages share (the 2026-12-03 restyle canvas, in the site's tokens). Plain constants,
 * no components: ui.tsx holds only components (the react-refresh lint rule refuses a constant beside them).
 * The canvas draws its rounded corners at 7, 8, 10, 12, 14 and 16 px; the site's radius scale (--radius 4 px) has
 * none of those, so they are written out.
 */

/** The bordered tag's tones (ui.tsx Tag): what each is for is in Tag's comment. */
export type TagTone = 'neutral' | 'gold' | 'ok' | 'danger'

export const tagToneClass: Record<TagTone, string> = {
  neutral: 'border-line bg-raised text-soft',
  gold: 'border-primary/30 bg-primary/10 text-primary',
  ok: 'border-ok/30 bg-ok/12 text-ok',
  danger: 'border-danger/30 bg-danger/10 text-danger',
}

/**
 * A table inside a Card: the body text 13.5 px in the soft tone. Card clips (overflow-hidden), so the caller wraps the
 * table in its own `overflow-x-auto` box to scroll it sideways when it is wider.
 */
export const tableClass = 'w-full border-collapse text-[13.5px] text-soft'

/** A column head: 44 px, the small uppercase label; 12 px between columns, 20 px at the card's edges. */
export const thClass =
  'h-11 px-1.5 text-left align-middle text-[11px] font-bold tracking-widest whitespace-nowrap text-muted-foreground uppercase first:pl-5 last:pr-5'

/** A body cell: a 52 px row with the hairline above it. */
export const tdClass = 'h-13 border-t border-border px-1.5 align-middle first:pl-5 last:pr-5'

/** The link that opens a row (the player's head and name, a rank's name): bold, gold on hover, 44 px tall on phones. */
export const rowLinkClass = cn(
  'inline-flex max-w-full min-w-0 items-center gap-3 rounded-sm text-sm font-bold text-foreground transition-colors hover:text-primary max-md:min-h-11',
  focusRing,
)

/**
 * A filter's select (16 px text on phones: no zoom on focus), drawn without the browser's arrow: the caller puts a small chevron icon over its right side
 * (pointer-events-none, right-3), as the canvas does. On the card colour: the filters sit on the page, not in a card.
 */
export const selectClass =
  'min-h-11 w-full min-w-0 cursor-pointer appearance-none rounded-[10px] border border-line bg-card pr-9.5 pl-3.5 text-base font-semibold md:text-sm text-foreground transition-colors outline-none focus-visible:border-primary/60 focus-visible:ring-3 focus-visible:ring-primary/20 disabled:cursor-default disabled:opacity-60'

/** A form field: 44 px on the page's own dark, 16 px text on phones (no zoom on focus), a red edge when invalid. */
export const inputClass =
  'min-h-11 w-full min-w-0 rounded-[10px] border border-line bg-background px-3.5 text-base text-foreground transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-primary/60 focus-visible:ring-3 focus-visible:ring-primary/20 disabled:text-muted-foreground aria-invalid:border-danger md:text-sm'

/**
 * A field that cannot be changed (the editor's LuckPerms group): the card's own colour and edge, the value in mono,
 * muted. Put it on the disabled input's box.
 */
export const readOnlyInputClass =
  'flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-[10px] border border-border bg-card px-3.5 font-mono text-[13px] text-muted-foreground'

/** A field's label above it: 13 px, medium, muted. */
export const fieldLabelClass = 'text-[13px] font-medium text-muted-foreground'

/** The quiet line under a field ("Markdown: # címsor, …", "nem kötelező"): 12.5 px, muted. */
export const hintClass = 'text-[12.5px] text-muted-foreground'

/**
 * The buttons. Each carries its own height, so it works on the site's `ui/button` (`<Button className={…}>`) and on a
 * router link alike; on a link styled with buttonVariants use `cn(buttonVariants(), goldButtonClass)`, never
 * `buttonVariants({className})` (cva appends without tailwind-merge, frontend CLAUDE.md UX-1). Every one is at least
 * 44 px tall below md.
 */
const buttonBase = cn(
  'inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] border text-sm font-bold whitespace-nowrap no-underline transition-colors disabled:cursor-default disabled:opacity-60 max-md:min-h-11 [&_svg]:size-4',
  focusRing,
)

/** The page's main action ("Mentés", "Új rang", "Létrehozás"): gold, the dark text on it. */
export const goldButtonClass = cn(
  buttonBase,
  'border-primary bg-primary px-4.5 text-primary-foreground hover:border-primary/85 hover:bg-primary/85',
)

/** A quiet bordered action ("Nyilvános profil", "Előnézet", "Szűrők törlése"). */
export const secondaryButtonClass = cn(
  buttonBase,
  'border-line bg-raised px-4 text-foreground hover:border-primary/40 hover:bg-raised hover:text-primary',
)

/** A small bordered action inside a row ("Módosítás"): 40 px, 13 px text (44 px below md). */
export const smallButtonClass = cn(
  buttonBase,
  'h-10 border-line bg-raised px-3 text-[13px] text-foreground hover:border-primary/40 hover:bg-raised hover:text-primary',
)

/** A text-only action ("Elvetés"). */
export const ghostButtonClass = cn(
  buttonBase,
  'border-transparent bg-transparent px-3.5 text-soft hover:bg-raised hover:text-foreground',
)

/** A destructive action ("Rang törlése"): red text on a red edge. */
export const dangerButtonClass = cn(
  buttonBase,
  'border-danger/30 bg-transparent px-4 text-danger hover:bg-danger/10 hover:text-danger',
)

/**
 * A confirmation's (`ui/alert-dialog`) two buttons on the site's `ui/button`: 44 px and round. The confirming one is
 * the button's own gold, or `confirmDangerButtonClass` (red) for taking something away.
 */
export const confirmButtonClass = 'h-11 rounded-full px-5 font-bold'

/** A confirmation's red button ("Kikapcsolás", "Levonás"). */
export const confirmDangerButtonClass = cn(confirmButtonClass, 'bg-danger text-background hover:bg-danger/85')

/**
 * The popup shell (artboards AzonosIp, RangElonezet), for `ui/dialog`'s DialogContent: 16 px corners, no padding or gap
 * of its own (its header row and body bring theirs). Pass `showCloseButton={false}` and put a DialogClose with
 * dialogCloseClass into a dialogHeaderClass row beside a DialogTitle with dialogTitleClass. No overflow class: the
 * content's own overflow-y-auto keeps a tall popup scrolling on a short phone (and clips the corners).
 */
export const dialogClass = 'gap-0 rounded-[16px] border-line bg-card p-0 shadow-2xl'

/** The popup's header row: the title on the left, the close on the right, the hairline under it. */
export const dialogHeaderClass = 'flex items-center justify-between gap-3 border-b border-border py-2 pr-2 pl-5'

/** The popup's title: Manrope 15 px bold (not the dialog's default serif). */
export const dialogTitleClass = 'font-sans text-[15px] leading-tight font-bold text-foreground'

/** The popup's close button: a 44 px square, muted until hovered. */
export const dialogCloseClass = cn(
  'grid size-11 shrink-0 cursor-pointer place-items-center rounded-[10px] text-muted-foreground transition-colors hover:bg-raised hover:text-foreground',
  focusRing,
)
