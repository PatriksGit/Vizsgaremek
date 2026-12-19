import { faEye } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useRef, useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { MANAGEMENT_PAGES, managementRankPage } from '@/features/app/nav'
import { useHere } from '@/hooks/useHere'
import { ApiError, formMessage } from '@/lib/api'
import { applyApiError } from '@/lib/applyApiError'
import { blurAfterPointerClick } from '@/lib/focus'
import { toastError } from '@/lib/toastError'

import { ghostButtonClass, goldButtonClass, secondaryButtonClass } from './look'
import { PageHeader } from './PageHeader'
import { barActionsClass, RankForm, StickyActions } from './RankForm'
import { checkedGif, checkedPrefix, Refusal } from './rankImages'
import { ImageTile, TileImage } from './RankImageTile'
import { useCreateRank } from './ranksApi'
import { rankErrorFields, rankFormValues, rankText, type RankFormValues } from './rankSchema'

type Picked = { file: File; url: string }

/**
 * One image picked for the create form: the checked file with a local preview, the refusal's text, the pick handler
 * and the X's clear. A refusal keeps the earlier pick; a replaced, cleared or unmounted preview URL is revoked.
 */
function usePicked(check: (file: File) => File | Promise<File>) {
  const [picked, setPicked] = useState<Picked | null>(null)
  const [error, setError] = useState<string | null>(null)
  // A check on its way holds Létrehozás back: the POST would leave the picked file out (A2-1).
  const [checking, setChecking] = useState(false)
  // Only the latest pick counts: a slow prefix check must not overwrite a newer pick.
  const latest = useRef(0)

  // A check that ends after the page is gone no longer counts: it would make an object URL nothing revokes (A2-3).
  useEffect(
    () => () => {
      latest.current += 1
    },
    [],
  )

  useEffect(() => {
    const url = picked?.url
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [picked?.url])

  async function pick(file: File) {
    const mine = ++latest.current
    setError(null)
    setChecking(true)
    try {
      const ready = await check(file)
      if (mine === latest.current) setPicked({ file: ready, url: URL.createObjectURL(ready) })
    } catch (refusal) {
      if (mine === latest.current) setError(refusal instanceof Refusal ? refusal.message : formMessage(refusal))
    } finally {
      if (mine === latest.current) setChecking(false)
    }
  }

  /** The X: the tile is empty again, and a check still on its way for an earlier pick no longer counts. */
  function clear() {
    latest.current += 1
    setError(null)
    setChecking(false)
    setPicked(null)
  }

  return { picked, error, checking, setError, pick, clear }
}

/**
 * /management/gazdasag/uj-rang (artboards UjRang, MobilUjRang): a new rank, its GIF and prefix (both optional: a rank may have no
 * GIF, owner 2026-12-03) picked before the one multipart POST; the same cards as the edit page, a picked image shown in
 * its tile (the X clears the pick) and in the preview. "Elvetés" leads back to the ranks list.
 */
export function ManagementNewRankPage() {
  const create = useCreateRank()
  const navigate = useNavigate()
  // A rank created after the manager moved on does not pull them back (review A2-1).
  const here = useHere()
  const gif = usePicked(checkedGif)
  const prefix = usePicked(checkedPrefix)

  async function save(values: RankFormValues, form: UseFormReturn<RankFormValues>) {
    gif.setError(null)
    prefix.setError(null)
    try {
      const rank = await create.mutateAsync({
        ...rankText(values),
        group: values.group,
        gif: gif.picked?.file ?? null,
        prefix: prefix.picked?.file ?? null,
      })
      toast.success('Rang létrehozva.')
      if (here.current !== null) navigate(managementRankPage(rank.group), { replace: true })
    } catch (failure) {
      // Once the page is left its fields can say nothing: a toast does.
      if (here.current === null) return toastError(failure)
      if (!(failure instanceof ApiError)) {
        applyApiError(failure, form.setError, rankErrorFields(values))
        return
      }
      const { gif: gifError, prefix: prefixError, ...rest } = failure.fieldErrors
      gif.setError(gifError ?? null)
      prefix.setError(prefixError ?? null)
      // A file error alone is shown under its picker; repeating it in the form's error line would be noise.
      if (Object.keys(rest).length > 0 || (!gifError && !prefixError)) {
        applyApiError(new ApiError(failure.status, failure.message, rest, { code: failure.code }), form.setError, rankErrorFields(values))
      }
    }
  }

  return (
    <>
      <PageHeader title="Új rang" back={{ to: MANAGEMENT_PAGES.economy, label: 'Gazdaság' }} />
      <RankForm
        defaults={rankFormValues()}
        group={{ editable: true }}
        // No rank yet: no LuckPerms colour to show (the site gold in that mode), the picked files' local previews.
        luckpermsColor={null}
        previewImages={{ gifUrl: gif.picked?.url ?? null, prefixUrl: prefix.picked?.url ?? null }}
        onSubmit={save}
        footer={(_form, busy, openPreview) => (
          <StickyActions>
            <div className={barActionsClass}>
              <Link to={MANAGEMENT_PAGES.economy} onClick={blurAfterPointerClick} className={ghostButtonClass}>
                Elvetés
              </Link>
              <Button type="button" variant="ghost" onClick={openPreview} className={secondaryButtonClass}>
                <FontAwesomeIcon icon={faEye} aria-hidden="true" />
                Előnézet
              </Button>
              <Button type="submit" disabled={busy || gif.checking || prefix.checking} className={goldButtonClass}>
                {busy ? 'Létrehozás…' : 'Létrehozás'}
              </Button>
            </div>
          </StickyActions>
        )}
      >
        {(values) => {
          // The picked images are named after the rank as typed ("Vip GIF").
          const name = values.name.trim()
          return (
            <div className="grid flex-1 grid-cols-2 gap-4">
              {(['gif', 'prefix'] as const).map((part) => {
                const { picked, error, pick, clear } = part === 'gif' ? gif : prefix
                return (
                  <ImageTile
                    key={part}
                    part={part}
                    image={picked && <TileImage part={part} url={picked.url} name={name} />}
                    caption={picked?.file.name}
                    // Locked while the rank is being made: a pick or a removal now would not be in it.
                    busy={create.isPending ? (picked ? 'upload' : 'remove') : null}
                    error={error}
                    onPick={(file) => void pick(file)}
                    onRemove={clear}
                  />
                )
              })}
            </div>
          )
        }}
      </RankForm>
    </>
  )
}
