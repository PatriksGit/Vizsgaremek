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
import {
  useChangeRankGif,
  useChangeRankPrefix,
  useRemoveRankGif,
  useRemoveRankPrefix,
  type ManagementRank,
} from './ranksApi'
import { IconButton } from './ui'
import { useLeaveWhenGone } from './useLeaveWhenGone'

type Part = 'gif' | 'prefix'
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
  /** "GIF" / "Prefix kép": the tile's label and its region's name ("nem kötelező" follows it, outside the name). */
  title: string
  accept: string
  /** The hidden file input's name (tests pick through it). */
  inputLabel: string
  /** The empty tile's text and name: "GIF kiválasztása" (the name stays while its text reads "Feltöltés…"). */
  pickLabel: string
  /** The filled tile's name: a click on it picks a replacement ("Csere: GIF"). */
  replaceLabel: string
  /** The X's name: "GIF törlése". */
  removeLabel: string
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
export function ImageTile({
  title,
  accept,
  inputLabel,
  pickLabel,
  replaceLabel,
  removeLabel,
  image,
  caption,
  busy = null,
  error,
  onPick,
  onRemove,
}: ImageTileProps) {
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

/** The stored banner GIF: a pick uploads at once, the X removes it at once (a rank may have no GIF, owner 2026-12-03). */
export function GifField({ rank }: { rank: ManagementRank }) {
  const change = useChangeRankGif(rank.group)
  const removal = useRemoveRankGif(rank.group)
  const writes = useImageWrites('gif')

  return (
    <ImageTile
      title="GIF"
      accept="image/gif"
      inputLabel="GIF fájl"
      pickLabel="GIF kiválasztása"
      replaceLabel="Csere: GIF"
      removeLabel="GIF törlése"
      image={rank.gifUrl ? <img src={rank.gifUrl} alt={`${rank.name} GIF`} className="h-auto max-h-27 w-auto max-w-full" /> : null}
      busy={writes.busy}
      error={writes.error}
      onPick={(file) => writes.upload(file, checkedGif, (ready) => change.mutateAsync(ready), 'GIF lecserélve.')}
      onRemove={() => writes.remove(() => removal.mutateAsync(), 'GIF eltávolítva.')}
    />
  )
}

/** The stored in-game prefix: a pick is trimmed, then uploaded at once; the X removes it at once. */
export function PrefixField({ rank }: { rank: ManagementRank }) {
  const change = useChangeRankPrefix(rank.group)
  const removal = useRemoveRankPrefix(rank.group)
  const writes = useImageWrites('prefix')

  return (
    <ImageTile
      title="Prefix kép"
      accept="image/png"
      inputLabel="Prefix kép fájl"
      pickLabel="Prefix kép kiválasztása"
      replaceLabel="Csere: prefix kép"
      removeLabel="Prefix kép törlése"
      image={rank.prefixUrl ? <PrefixImage url={rank.prefixUrl} alt={`${rank.name} prefix kép`} /> : null}
      busy={writes.busy}
      error={writes.error}
      onPick={(file) => writes.upload(file, checkedPrefix, (ready) => change.mutateAsync(ready), 'Prefix kép lecserélve.')}
      onRemove={() => writes.remove(() => removal.mutateAsync(), 'Prefix kép eltávolítva.')}
    />
  )
}

/** The prefix's pixel art, enlarged without blur (the canvas draws it 46 px tall). */
export function PrefixImage({ url, alt }: { url: string; alt: string }) {
  return <img src={url} alt={alt} className="h-11.5 w-auto max-w-full object-contain [image-rendering:pixelated]" />
}
