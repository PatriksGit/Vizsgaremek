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
 * Tiles in a grid: two across below md (and from md), but one across when a large text size makes two too narrow for a
 * tile's value and button (a part is at least 9rem, which grows with the text; 50% less half the gap keeps two on a
 * normal phone). Gap and any wider column count are the caller's.
 */
export const tileGridClass = 'grid grid-cols-[repeat(auto-fit,minmax(max(9rem,calc(50%-0.5rem-1px)),1fr))] md:grid-cols-2'

/**
 * The small stat tiles (the player page, the overview's server numbers): two across below xl, four from xl. The overview's
 * row spans its whole grid, so ServerStats adds four across from lg.
 */
export const statTilesClass = cn(tileGridClass, 'gap-4 md:gap-5 xl:grid-cols-4')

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

/** A form field: 44 px on the page's own dark, 16 px text on phones (no zoom on focus), a red edge when invalid. */
export const inputClass =
  'min-h-11 w-full min-w-0 rounded-[10px] border border-field-line bg-background px-3.5 text-base text-foreground transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-primary/60 focus-visible:ring-3 focus-visible:ring-primary/20 disabled:text-muted-foreground aria-invalid:border-danger md:text-sm'

/**
 * A field that cannot be changed (the editor's LuckPerms group): the card's own colour and edge, the value in mono,
 * muted. Put it on the disabled input's box (no focus ring: a disabled input takes no focus).
 */
export const readOnlyInputClass =
  'flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-[10px] border border-border bg-card px-3.5 font-mono text-[13px] text-muted-foreground'

/**
 * A field's box when something sits inside it beside the input (the "rúna" and "%" suffixes, the colour swatch): the
 * input's look on the wrapper, its focus ring when the input inside has the focus, a red edge when the field is refused.
 */
export const fieldBoxClass =
  'flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-[10px] border border-field-line bg-background px-3.5 transition-colors focus-within:border-primary/60 focus-within:ring-3 focus-within:ring-primary/20 data-invalid:border-danger'

/** The input inside such a box: no look of its own, 16 px text on phones (no zoom on focus). */
export const boxedInputClass =
  'h-10.5 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground md:text-sm'

/** A refusal under its field (the rank form's fields, its price rows and image tiles). */
export const errorClass = 'text-[12.5px] text-danger'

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

