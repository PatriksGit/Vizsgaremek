import { useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { RankBanner } from '@/features/ranks/RankParts'
import { RankPreview } from '@/features/ranks/RankPreview'
import { ApiError, formMessage } from '@/lib/api'

import { checkedGif, checkedPrefix } from './rankImages'
import { useChangeRankGif, useChangeRankPrefix, useRemoveRankPrefix, type ManagementRank } from './ranksApi'
import { useLeaveWhenGone } from './useLeaveWhenGone'

type Part = 'gif' | 'prefix'
type Busy = 'upload' | 'remove' | null

/** The browser's own refusal of a picked file (rankImages.ts), apart from a failed write. */
class Refusal extends Error {}

/**
 * One image's writes, one at a time (a ref set before the request: isPending updates only after a render). A refusal
 * or a failure shows under the field; a rank another manager deleted meanwhile toasts and returns to the list while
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

  return { busy, error, run, upload }
}

type ImageFieldProps = {
  title: string
  preview: ReactNode
  accept: string
  /** The hidden file input's name (tests pick through it). */
  inputLabel: string
  /** The Csere button's screen-reader name. */
  replaceLabel: string
  busy: Busy
  error: string | null
  onPick: (file: File) => void
  /** Eltávolítás, only while there is something to remove. */
  remove?: { label: string; onRemove: () => void }
}

/** The look both image fields share: a label (h3, under the Képek card's title), the preview, the buttons, the error line. */
function ImageField({ title, preview, accept, inputLabel, replaceLabel, busy, error, onPick, remove }: ImageFieldProps) {
  const input = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const errorId = useId()

  function picked(event: ChangeEvent<HTMLInputElement>) {
    const element = event.currentTarget
    const file = element.files?.[0]
    // Emptied after EVERY pick, before anything waits: otherwise picking the same file again fires no change.
    element.value = ''
    if (file) onPick(file)
  }

  return (
    <section aria-labelledby={titleId} className="flex min-w-0 flex-col gap-3">
      <h3 id={titleId} className="text-sm leading-snug font-medium text-foreground">
        {title}
      </h3>
      {preview}
      <input ref={input} type="file" accept={accept} aria-label={inputLabel} hidden onChange={picked} />
      <div className="flex flex-wrap gap-2.5">
        <Button
          type="button"
          variant="outline"
          onClick={() => input.current?.click()}
          disabled={busy !== null}
          aria-label={replaceLabel}
          aria-describedby={error ? errorId : undefined}
          className="h-11 rounded-full px-5 font-bold md:h-10"
        >
          {busy === 'upload' ? 'Feltöltés…' : 'Csere'}
        </Button>
        {remove && (
          <Button
            type="button"
            variant="outline"
            onClick={remove.onRemove}
            disabled={busy !== null}
            aria-label={remove.label}
            className="h-11 rounded-full border-danger/50 px-5 font-bold text-danger hover:bg-danger/10 hover:text-danger md:h-10"
          >
            {busy === 'remove' ? 'Eltávolítás…' : 'Eltávolítás'}
          </Button>
        )}
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  )
}

/** The banner GIF: RankBanner as the preview and "Csere", which uploads the picked file at once. */
export function GifField({ rank }: { rank: ManagementRank }) {
  const change = useChangeRankGif(rank.group)
  const writes = useImageWrites('gif')

  return (
    <ImageField
      title="GIF"
      preview={<RankBanner rank={rank} className="rounded-xl border border-line bg-background p-2" />}
      accept="image/gif"
      inputLabel="GIF fájl"
      replaceLabel="Csere: GIF"
      busy={writes.busy}
      error={writes.error}
      onPick={(file) => writes.upload(file, checkedGif, (ready) => change.mutateAsync(ready), 'GIF lecserélve.')}
    />
  )
}

/** The in-game prefix: RankPreview with the player's own head, "Csere" (trimmed, then uploaded) and "Eltávolítás". */
export function PrefixField({ rank }: { rank: ManagementRank }) {
  const change = useChangeRankPrefix(rank.group)
  const removal = useRemoveRankPrefix(rank.group)
  const writes = useImageWrites('prefix')

  return (
    <ImageField
      title="Prefix kép"
      preview={<RankPreview rank={rank} />}
      accept="image/png"
      inputLabel="Prefix kép fájl"
      replaceLabel="Csere: prefix kép"
      busy={writes.busy}
      error={writes.error}
      onPick={(file) => writes.upload(file, checkedPrefix, (ready) => change.mutateAsync(ready), 'Prefix kép lecserélve.')}
      remove={
        rank.prefixUrl
          ? {
              label: 'Eltávolítás: prefix kép',
              onRemove: () =>
                void writes.run('remove', async () => {
                  await removal.mutateAsync()
                  return 'Prefix kép eltávolítva.'
                }),
            }
          : undefined
      }
    />
  )
}
