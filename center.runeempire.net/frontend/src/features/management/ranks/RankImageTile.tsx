import { faArrowUpFromBracket } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useId, useRef, type ChangeEvent, type ReactElement, type ReactNode } from 'react'

import { fieldLabelClass, hintClass } from '@/components/app/fieldText'
import { focusRing } from '@/components/app/interactive'
import { FieldError } from '@/components/ui/field'
import { cn } from '@/lib/utils'

import type { RankImagePart as Part } from './ranksApi'

/**
 * Each image tile's texts (both pages): its label and region name ("nem kötelező" follows it, outside the name), the
 * file input's name (tests pick through it), the empty tile's text and name, the filled tile's name (a click picks a
 * replacement), the remove button's name, and the word after the rank's name in the image's alt text.
 */
const TILE_TEXTS = {
  gif: {
    title: 'GIF',
    accept: 'image/gif',
    inputLabel: 'GIF fájl',
    pickLabel: 'GIF kiválasztása',
    replaceLabel: 'Csere: GIF',
    removeLabel: 'Eltávolítás: GIF',
    alt: 'GIF',
  },
  prefix: {
    title: 'Prefix kép',
    accept: 'image/png',
    inputLabel: 'Prefix kép fájl',
    pickLabel: 'Prefix kép kiválasztása',
    replaceLabel: 'Csere: prefix kép',
    removeLabel: 'Eltávolítás: prefix kép',
    alt: 'prefix kép',
  },
} as const

/** What the tile is waiting for; null = nothing. */
export type Busy = 'upload' | 'remove' | null

type ImageTileProps = {
  /** Which image: its texts (TILE_TEXTS). */
  part: Part
  /**
   * The image the tile shows; null = an empty tile. An element, not any ReactNode: `false` or `undefined` (a
   * `picked && …` that is not null) would otherwise count as an image and draw an empty filled tile.
   */
  image: ReactElement | null
  /** A quiet line under the image (the create page: the picked file's name). */
  caption?: ReactNode
  busy?: Busy
  error: string | null
  onPick: (file: File) => void
  onRemove: () => void
}

/**
 * One image of the Képek card (artboards RangSzerkeszto, UjRang; 2026-12-03 restyle): the label with "nem kötelező",
 * then a 162 px tile, filled or empty. Empty: a dashed button "GIF kiválasztása" that opens the file picker. Filled: the image, the whole
 * tile a button that picks a replacement ("Csere: GIF"), and the text button "Eltávolítás" in its corner (named after
 * removeLabel) that removes it. No drag-and-drop. It is a sibling of the tile's button, never inside it. After
 * either one the focus is on the tile's button.
 */
export function ImageTile({ part, image, caption, busy = null, error, onPick, onRemove }: ImageTileProps) {
  const { title, accept, inputLabel, pickLabel, replaceLabel, removeLabel } = TILE_TEXTS[part]
  const input = useRef<HTMLInputElement>(null)
  const tileButton = useRef<HTMLButtonElement>(null)
  // Set by the first pick or removal: a page just opened must not jump to the tile.
  const used = useRef(false)
  const titleId = useId()
  const errorId = useId()
  const filled = image !== null
  const describedBy = error ? errorId : undefined

  // A pick or a removal disables the pressed button, then may take it away, and the focus drops to the page's body: back
  // to the tile, unless the manager has moved on to something else.
  useEffect(() => {
    if (used.current && busy === null && document.activeElement === document.body) tileButton.current?.focus({ preventScroll: true })
  }, [filled, busy])

  function picked(event: ChangeEvent<HTMLInputElement>) {
    const element = event.currentTarget
    const file = element.files?.[0]
    // Emptied after EVERY pick, before anything waits: otherwise picking the same file again fires no change.
    element.value = ''
    if (!file) return
    used.current = true
    onPick(file)
  }

  function remove() {
    used.current = true
    onRemove()
  }

  const tile = 'relative flex min-h-40.5 flex-1 flex-col items-center justify-center gap-2 rounded-[12px] border bg-background p-4'

  return (
    <section aria-labelledby={titleId} className="@container flex min-w-0 flex-col gap-2">
      {/* Phones: always two lines, so the two tiles side by side start level ("Prefix kép" wrapped, "GIF" did not). */}
      <p className="flex items-baseline gap-x-2 max-md:flex-col">
        <span id={titleId} className={fieldLabelClass}>
          {title}
        </span>
        <span className={hintClass}>nem kötelező</span>
      </p>
      <input ref={input} type="file" accept={accept} aria-label={inputLabel} hidden onChange={picked} />
      {filled ? (
        // The image starts under the Eltávolítás button, which covered its top.
        <div className={cn(tile, 'border-line pt-14 md:pt-12')}>
          {image}
          {caption && <span className="max-w-full truncate text-[13px] text-muted-foreground">{caption}</span>}
          <button
            ref={tileButton}
            type="button"
            aria-label={replaceLabel}
            title={replaceLabel}
            aria-describedby={describedBy}
            onClick={() => input.current?.click()}
            disabled={busy !== null}
            className={cn(
              'absolute inset-0 grid cursor-pointer place-items-center rounded-[12px] text-sm font-bold text-foreground transition-colors hover:bg-primary/5 disabled:cursor-default',
              busy === 'upload' && 'bg-background/80',
              focusRing,
            )}
          >
            {busy === 'upload' ? 'Feltöltés…' : null}
          </button>
          <button
            type="button"
            aria-label={removeLabel}
            title={removeLabel}
            onClick={remove}
            disabled={busy !== null}
            // The padding in px like the 13 px text: in rem a 200 % text size made the button wider than the tile.
            className={cn(
              'absolute top-2 right-2 z-10 cursor-pointer rounded-[8px] border border-line bg-card px-2.5 text-[13px] font-bold text-soft transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-60 max-md:min-h-11 md:h-8',
              focusRing,
            )}
          >
            Eltávolítás
          </button>
        </div>
      ) : (
        <button
          ref={tileButton}
          type="button"
          aria-label={pickLabel}
          aria-describedby={describedBy}
          onClick={() => input.current?.click()}
          disabled={busy !== null}
          className={cn(
            tile,
            'cursor-pointer border-dashed border-field-line text-center text-sm font-bold wrap-anywhere text-foreground transition-colors hover:border-primary/40 disabled:cursor-default disabled:opacity-60',
            focusRing,
          )}
        >
          <FontAwesomeIcon icon={faArrowUpFromBracket} className="size-5.5 text-primary" aria-hidden="true" />
          {busy === 'upload' ? (
            'Feltöltés…'
          ) : (
            <>
              {/* The name is the aria-label; below md, and in a tile too narrow for one line (1024 px), the
                  visible text is the short "Kiválasztás" (MobilUjRang). */}
              <span className="max-md:hidden @max-[12rem]:hidden">{pickLabel}</span>
              <span className="md:@min-[12rem]:hidden">Kiválasztás</span>
            </>
          )}
        </button>
      )}
      {/* Two lines' room, always kept: an error moves nothing, and the two tiles stay equal. */}
      <div className="-mt-1 -mb-5 min-h-8">
        <FieldError id={errorId} className="m-0">
          {error}
        </FieldError>
      </div>
    </section>
  )
}

/**
 * An image in its tile, named after the rank ("Vip GIF"; the bare title while the create page has no name yet). The
 * prefix's pixel art is enlarged without blur (the canvas draws it 46 px tall).
 */
export function TileImage({ part, url, name }: { part: Part; url: string; name: string }) {
  const alt = name ? `${name} ${TILE_TEXTS[part].alt}` : TILE_TEXTS[part].title
  const size = part === 'gif' ? 'h-auto max-h-24' : 'h-11.5 object-contain [image-rendering:pixelated]'
  return <img src={url} alt={alt} className={cn(size, 'w-auto max-w-full')} />
}
