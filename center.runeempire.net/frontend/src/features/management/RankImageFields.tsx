import { faArrowUpFromBracket } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactElement, type ReactNode } from 'react'
import { toast } from 'sonner'

import { focusRing } from '@/components/app/interactive'
import { FieldError } from '@/components/ui/field'
import { ApiError, formMessage } from '@/lib/api'
import { useHere } from '@/lib/here'
import { cn } from '@/lib/utils'

import { fieldLabelClass, hintClass } from './look'
import { checkedGif, checkedPrefix } from './rankImages'
import { useChangeRankImage, useRemoveRankImage, type ManagementRank, type RankImagePart as Part } from './ranksApi'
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

/** How long "Visszavonás" stays up: long enough for a keyboard or screen-reader user to reach it (sonner's 4 s is not). */
const UNDO_MS = 10_000

type Busy = 'upload' | 'remove' | null

/** What a write ends with: the success toast's text, and optionally what its "Visszavonás" button does. */
type Done = string | { text: string; undo?: () => void }

/** The browser's own refusal of a picked file (rankImages.ts), apart from a failed write. */
class Refusal extends Error {}

/**
 * One image's writes, one at a time (a ref set before the request: isPending updates only after a render). A refusal
 * or a failure shows under the tile; a rank another manager deleted meanwhile toasts and returns to the list while
 * the manager is still on the page (useLeaveWhenGone, shared with the page's save and delete).
 */
function useImageWrites(part: Part) {
  const leaveWhenGone = useLeaveWhenGone()
  const here = useHere()
  const sending = useRef(false)
  // The undo toast on this tile, if one is up: any later write on the tile, or leaving the page, withdraws the offer.
  const undoToast = useRef<string | null>(null)
  const [busy, setBusy] = useState<Busy>(null)
  const [error, setError] = useState<string | null>(null)
  const toastId = useId()

  function withdrawUndo() {
    if (undoToast.current === null) return
    toast.dismiss(undoToast.current)
    undoToast.current = null
  }

  useEffect(() => withdrawUndo, [])

  async function run(kind: Exclude<Busy, null>, write: () => Promise<Done>) {
    if (sending.current) return
    sending.current = true
    setBusy(kind)
    setError(null)
    try {
      const done = await write()
      if (typeof done === 'string') toast.success(done)
      // Once the page is left nothing can withdraw the offer any more, so none is made.
      else if (done.undo && here.current !== null) {
        undoToast.current = toastId
        toast.success(done.text, { id: toastId, duration: UNDO_MS, action: { label: 'Visszavonás', onClick: done.undo } })
      } else toast.success(done.text)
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
      // Only now: a refused file changed nothing, so the removed image can still be put back.
      withdrawUndo()
      await send(ready)
      return done
    })
  }

  /** The image's own removal, at once (the X): `write` ends with the toast, and may offer an undo. */
  function remove(write: () => Promise<Done>) {
    void run('remove', () => {
      withdrawUndo()
      return write()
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
 * tile a button that picks a replacement ("Csere: GIF"), and the text button "Eltávolítás" in its corner (named after
 * removeLabel) that removes it. No drag-and-drop. It is a sibling of the tile's button, never inside it. After it
 * empties the tile, the focus moves to the empty tile's button (it is gone).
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
      {/* Phones: always two lines, so the two tiles side by side start level ("Prefix kép" wrapped, "GIF" did not). */}
      <p className="flex items-baseline gap-x-2 max-md:flex-col">
        <span id={titleId} className={fieldLabelClass}>
          {title}
        </span>
        <span className={hintClass}>nem kötelező</span>
      </p>
      <input ref={input} type="file" accept={accept} aria-label={inputLabel} hidden onChange={picked} />
      {filled ? (
        // Below md the image starts under the 44 px Eltávolítás button (it covered the image's top on a phone).
        <div className={cn(tile, 'border-line max-md:pt-14')}>
          {image}
          {caption && <span className="max-w-full truncate text-[13px] text-muted-foreground">{caption}</span>}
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
          <button
            type="button"
            aria-label={removeLabel}
            title={removeLabel}
            onClick={remove}
            disabled={busy !== null}
            // The padding in px like the 12.5 px text: in rem a 200 % text size made the button wider than the tile.
            className={cn(
              'absolute top-2 right-2 z-10 cursor-pointer rounded-lg border border-line bg-card px-2.5 text-[13px] font-bold text-soft transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-60 max-md:min-h-11 md:h-8',
              focusRing,
            )}
          >
            Eltávolítás
          </button>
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
            'cursor-pointer border-dashed border-field-line text-center text-sm font-bold wrap-anywhere text-foreground transition-colors hover:border-primary/40 disabled:cursor-default disabled:opacity-60',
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
        <FieldError id={errorId} className="mb-0">
          {error}
        </FieldError>
      )}
    </section>
  )
}

/** What a stored image's tile does: the browser's check of a pick, the toasts after a write, the backup file's name and type. */
const STORED = {
  gif: {
    check: checkedGif,
    changed: 'GIF lecserélve.',
    removed: 'GIF eltávolítva.',
    restored: 'GIF visszaállítva.',
    file: { name: 'gif.gif', type: 'image/gif' },
  },
  prefix: {
    check: checkedPrefix,
    changed: 'Prefix kép lecserélve.',
    removed: 'Prefix kép eltávolítva.',
    restored: 'Prefix kép visszaállítva.',
    file: { name: 'prefix.png', type: 'image/png' },
  },
}

/** The stored image as a File, to put it back after a removal; null when it cannot be read (the removal goes on without an undo). */
async function readBackup(url: string, { name, type }: { name: string; type: string }) {
  try {
    const response = await fetch(url)
    // A missing seeded file answers the SPA's index.html with a 200: only a real image counts as a backup.
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) return null
    return new File([await response.blob()], name, { type })
  } catch {
    return null
  }
}

/**
 * A stored image of the edit page: a pick is checked (the prefix trimmed), then uploaded at once; the X removes it at
 * once (a rank may have no GIF, owner 2026-12-03), after its bytes are read, so the toast's "Visszavonás" can upload it
 * again (the owner's pick, 2026-12-04).
 */
export function StoredImageField({ rank, part }: { rank: ManagementRank; part: Part }) {
  const change = useChangeRankImage(rank.group, part)
  const removal = useRemoveRankImage(rank.group, part)
  const writes = useImageWrites(part)
  const { check, changed, removed, restored, file } = STORED[part]
  const url = part === 'gif' ? rank.gifUrl : rank.prefixUrl

  const send = (ready: File) => change.mutateAsync(ready)

  async function removeWithUndo(): Promise<Done> {
    const backup = url ? await readBackup(url, file) : null
    await removal.mutateAsync()
    return backup ? { text: removed, undo: () => writes.upload(backup, check, send, restored) } : removed
  }

  return (
    <ImageTile
      part={part}
      image={url ? <TileImage part={part} url={url} name={rank.name} /> : null}
      busy={writes.busy}
      error={writes.error}
      onPick={(picked) => writes.upload(picked, check, send, changed)}
      onRemove={() => writes.remove(removeWithUndo)}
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
