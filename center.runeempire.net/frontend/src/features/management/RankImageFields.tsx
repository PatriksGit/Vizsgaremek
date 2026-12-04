import { faArrowUpFromBracket, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactElement, type ReactNode } from 'react'
import { toast } from 'sonner'

import { focusRing } from '@/components/app/interactive'
import { ApiError, formMessage } from '@/lib/api'
import { cn } from '@/lib/utils'

import { fieldLabelClass, hintClass } from './look'
import { errorClass } from './RankForm'
import { checkedGif, checkedPrefix } from './rankImages'
import { useChangeRankImage, useRemoveRankImage, type ManagementRank, type RankImagePart as Part } from './ranksApi'
import { IconButton } from './ui'
import { useLeaveWhenGone } from './useLeaveWhenGone'

/**
 * Each image tile's texts (both pages): its label and region name ("nem kötelező" follows it, outside the name), the
 * file input's name (tests pick through it), the empty tile's text and name, the filled tile's name (a click picks a
 * replacement), the X's name, and the word after the rank's name in the image's alt text.
 */
const TILE_TEXTS = {
  gif: {
    title: 'GIF',
    accept: 'image/gif',
    inputLabel: 'GIF fájl',
    pickLabel: 'GIF kiválasztása',
    replaceLabel: 'Csere: GIF',
    removeLabel: 'GIF törlése',
    alt: 'GIF',
  },
  prefix: {
    title: 'Prefix kép',
    accept: 'image/png',
    inputLabel: 'Prefix kép fájl',
    pickLabel: 'Prefix kép kiválasztása',
    replaceLabel: 'Csere: prefix kép',
    removeLabel: 'Prefix kép törlése',
    alt: 'prefix kép',
  },
} as const

type Busy = 'upload' | 'remove' | null

/** The browser's own refusal of a picked file (rankImages.ts), apart from a failed write. */
class Refusal extends Error {}

/**
 * One image's writes, one at a time (a ref set before the request: isPending updates only after a render). A refusal
 * or a failure shows under the tile; a rank another manager deleted meanwhile toasts and returns to the list while
 * the manager is still on the page (useLeaveWhenGone, shared with the page's save and delete).
 */
function useImageWrites(part: Part) {
  const leaveWhenGone = useLeaveWhenGone()
  const sending = useRef(false)
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(kind: Exclude<Busy, null>, write: () => Promise<string>) {
    if (sending.current) return
    sending.current = true
    setBusy(kind)
    setError(null)
    try {
      toast.success(await write())
    } catch (failure) {
      if (leaveWhenGone(failure)) return
      if (failure instanceof Refusal) setError(failure.message)
      else setError(failure instanceof ApiError ? failure.fieldErrors[part] || failure.message : formMessage(failure))
    } finally {
      sending.current = false
      setBusy(null)
    }
  }

  /** A picked file: checked (a refusal is the check's own text), then uploaded at once. */
  function upload(file: File, check: (file: File) => File | Promise<File>, send: (file: File) => Promise<unknown>, done: string) {
    void run('upload', async () => {
      let ready: File
      try {
        ready = await check(file)
      } catch (refusal) {
        // The checks refuse only with the backend's own texts (rankImages.ts).
        throw new Refusal(refusal instanceof Error ? refusal.message : formMessage(refusal))
      }
      await send(ready)
      return done
    })
  }

  /** The image's own DELETE, at once (the X). */
  function remove(send: () => Promise<unknown>, done: string) {
    void run('remove', async () => {
      await send()
      return done
    })
  }

  return { busy, error, upload, remove }
}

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
 * then a 132 px tile. Empty: a dashed button "GIF kiválasztása" that opens the file picker. Filled: the image, the whole
 * tile a button that picks a replacement ("Csere: GIF"), and the X in its corner that removes it. No drag-and-drop.
 * The X is a sibling of the tile's button, never inside it. After the X empties the tile, the focus moves to the
 * empty tile's button (the X is gone).
 */
export function ImageTile({ part, image, caption, busy = null, error, onPick, onRemove }: ImageTileProps) {
  const { title, accept, inputLabel, pickLabel, replaceLabel, removeLabel } = TILE_TEXTS[part]
  const input = useRef<HTMLInputElement>(null)
  const pickButton = useRef<HTMLButtonElement>(null)
  const focusAfterRemove = useRef(false)
  const titleId = useId()
  const errorId = useId()
  const filled = image !== null
  const describedBy = error ? errorId : undefined

  useEffect(() => {
    if (!focusAfterRemove.current || busy !== null) return
    focusAfterRemove.current = false
    if (!filled) pickButton.current?.focus()
  }, [filled, busy])

  function picked(event: ChangeEvent<HTMLInputElement>) {
    const element = event.currentTarget
    const file = element.files?.[0]
    // Emptied after EVERY pick, before anything waits: otherwise picking the same file again fires no change.
    element.value = ''
    if (file) onPick(file)
  }

  function remove() {
    focusAfterRemove.current = true
    onRemove()
  }

  const tile = 'relative flex min-h-33 flex-1 flex-col items-center justify-center gap-2 rounded-[12px] border bg-background p-4'

  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-2">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span id={titleId} className={fieldLabelClass}>
          {title}
        </span>
        <span className={hintClass}>nem kötelező</span>
      </p>
      <input ref={input} type="file" accept={accept} aria-label={inputLabel} hidden onChange={picked} />
      {filled ? (
        <div className={cn(tile, 'border-line')}>
          {image}
          {caption && <span className="max-w-full truncate text-[12.5px] text-muted-foreground">{caption}</span>}
          <button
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
          <IconButton
            icon={faXmark}
            label={removeLabel}
            onClick={remove}
            disabled={busy !== null}
            className="absolute top-2 right-2 z-10 text-soft"
          />
        </div>
      ) : (
        <button
          ref={pickButton}
          type="button"
          aria-label={pickLabel}
          aria-describedby={describedBy}
          onClick={() => input.current?.click()}
          disabled={busy !== null}
          className={cn(
            tile,
            'cursor-pointer border-dashed border-line text-center text-sm font-bold text-foreground transition-colors hover:border-primary/40 disabled:cursor-default disabled:opacity-60',
            focusRing,
          )}
        >
          <FontAwesomeIcon icon={faArrowUpFromBracket} className="size-5.5 text-primary" aria-hidden="true" />
          {busy === 'upload' ? (
            'Feltöltés…'
          ) : (
            <>
              {/* The name is the aria-label; below md the tile's visible text is the short "Kiválasztás" (MobilUjRang). */}
              <span className="max-md:hidden">{pickLabel}</span>
              <span className="md:hidden">Kiválasztás</span>
            </>
          )}
        </button>
      )}
      {error && (
        <p id={errorId} role="alert" className={errorClass}>
          {error}
        </p>
      )}
    </section>
  )
}

/** What a stored image's tile does: the browser's check of a pick, and the toasts after a write. */
const STORED = {
  gif: { check: checkedGif, changed: 'GIF lecserélve.', removed: 'GIF eltávolítva.' },
  prefix: { check: checkedPrefix, changed: 'Prefix kép lecserélve.', removed: 'Prefix kép eltávolítva.' },
}

/**
 * A stored image of the edit page: a pick is checked (the prefix trimmed), then uploaded at once; the X removes it at
 * once (a rank may have no GIF, owner 2026-12-03).
 */
export function StoredImageField({ rank, part }: { rank: ManagementRank; part: Part }) {
  const change = useChangeRankImage(rank.group, part)
  const removal = useRemoveRankImage(rank.group, part)
  const writes = useImageWrites(part)
  const { check, changed, removed } = STORED[part]
  const url = part === 'gif' ? rank.gifUrl : rank.prefixUrl

  return (
    <ImageTile
      part={part}
      image={url ? <TileImage part={part} url={url} name={rank.name} /> : null}
      busy={writes.busy}
      error={writes.error}
      onPick={(file) => writes.upload(file, check, (ready) => change.mutateAsync(ready), changed)}
      onRemove={() => writes.remove(() => removal.mutateAsync(), removed)}
    />
  )
}

/**
 * An image in its tile, named after the rank ("Vip GIF"; the bare title while the create page has no name yet). The
 * prefix's pixel art is enlarged without blur (the canvas draws it 46 px tall).
 */
export function TileImage({ part, url, name }: { part: Part; url: string; name: string }) {
  const alt = name ? `${name} ${TILE_TEXTS[part].alt}` : TILE_TEXTS[part].title
  const size = part === 'gif' ? 'h-auto max-h-27' : 'h-11.5 object-contain [image-rendering:pixelated]'
  return <img src={url} alt={alt} className={cn(size, 'w-auto max-w-full')} />
}
