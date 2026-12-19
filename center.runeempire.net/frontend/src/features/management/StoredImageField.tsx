import { useEffect, useId, useRef, useState } from 'react'
import { toast } from 'sonner'

import { ApiError, formMessage } from '@/lib/api'
import { useHere } from '@/lib/here'

import { checkedGif, checkedPrefix } from './rankImages'
import { ImageTile, TileImage, type Busy } from './RankImageTile'
import { useChangeRankImage, useRemoveRankImage, type ManagementRank, type RankImagePart as Part } from './ranksApi'
import { useLeaveWhenGone } from './useLeaveWhenGone'

/** How long "Visszavonás" stays up: long enough for a keyboard or screen-reader user to reach it (sonner's 4 s is not). */
const UNDO_MS = 10_000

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
