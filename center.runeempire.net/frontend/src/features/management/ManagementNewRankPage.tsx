import { faEye } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useRef, useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { MANAGEMENT_PAGES, managementRankPage } from '@/features/app/nav'
import { applyApiError } from '@/features/auth/errors'
import { ApiError, formMessage } from '@/lib/api'
import { blurAfterPointerClick } from '@/lib/focus'
import { useHere } from '@/lib/here'

import { ghostButtonClass, goldButtonClass, secondaryButtonClass } from './look'
import { barActionsClass, RankForm } from './RankForm'
import { ImageTile, PrefixImage } from './RankImageFields'
import { checkedGif, checkedPrefix } from './rankImages'
import { rankFormValues, rankText, type RankFormValues } from './rankSchema'
import { useCreateRank } from './ranksApi'
import { PageTitle } from './ui'

/** The backend's keys on the form's fields; gif and prefix are not form fields (the pickers show them). */
const fieldFor = {
  group: 'group',
  name: 'name',
  details: 'details',
  price_30: 'price30',
  price_90: 'price90',
  season_ends_on: 'seasonEndsOn',
  color: 'color',
} as const

type Picked = { file: File; url: string }

/**
 * One image picked for the create form: the checked file with a local preview, the refusal's text, the pick handler
 * and the X's clear. A refusal keeps the earlier pick; a replaced, cleared or unmounted preview URL is revoked.
 */
function usePicked(check: (file: File) => File | Promise<File>) {
  const [picked, setPicked] = useState<Picked | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Only the latest pick counts: a slow prefix check must not overwrite a newer pick.
  const latest = useRef(0)

  useEffect(() => {
    const url = picked?.url
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [picked?.url])

  async function pick(file: File) {
    const mine = ++latest.current
    setError(null)
    try {
      const ready = await check(file)
      if (mine === latest.current) setPicked({ file: ready, url: URL.createObjectURL(ready) })
    } catch (refusal) {
      if (mine === latest.current) setError(refusal instanceof Error ? refusal.message : formMessage(refusal))
    }
  }

  /** The X: the tile is empty again, and a check still on its way for an earlier pick no longer counts. */
  function clear() {
    latest.current += 1
    setError(null)
    setPicked(null)
  }

  return { picked, error, setError, pick, clear }
}

/**
 * /management/uj-rang (artboards UjRang, MobilUjRang): a new rank, its GIF and prefix (both optional: a rank may have no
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
      if (!(failure instanceof ApiError)) {
        applyApiError(failure, form.setError, fieldFor)
        return
      }
      const { gif: gifError, prefix: prefixError, ...rest } = failure.fieldErrors
      gif.setError(gifError ?? null)
      prefix.setError(prefixError ?? null)
      // A file error alone is shown under its picker; repeating it in the form's error line would be noise.
      if (Object.keys(rest).length > 0 || (!gifError && !prefixError)) {
        applyApiError(new ApiError(failure.status, failure.message, rest, { code: failure.code }), form.setError, fieldFor)
      }
    }
  }

  return (
    <>
      <PageTitle title="Új rang" />
      <RankForm
        defaults={rankFormValues()}
        group={{ editable: true }}
        // No rank yet: no LuckPerms colour to show (the site gold in that mode), the picked files' local previews.
        luckpermsColor={null}
        previewImages={{ gifUrl: gif.picked?.url ?? null, prefixUrl: prefix.picked?.url ?? null }}
        onSubmit={save}
        footer={(_form, busy, openPreview) => (
          <div className={barActionsClass}>
            <Link to={MANAGEMENT_PAGES.ranks} onClick={blurAfterPointerClick} className={ghostButtonClass}>
              Elvetés
            </Link>
            <Button type="button" variant="ghost" onClick={openPreview} className={secondaryButtonClass}>
              <FontAwesomeIcon icon={faEye} aria-hidden="true" />
              Előnézet
            </Button>
            <Button type="submit" disabled={busy} className={goldButtonClass}>
              {busy ? 'Létrehozás…' : 'Létrehozás'}
            </Button>
          </div>
        )}
      >
        {(values) => {
          // The picked images are named after the rank as typed ("Vip GIF").
          const name = values.name.trim()
          return (
            <div className="grid flex-1 grid-cols-2 gap-4">
              <ImageTile
                title="GIF"
                accept="image/gif"
                inputLabel="GIF fájl"
                pickLabel="GIF kiválasztása"
                replaceLabel="Csere: GIF"
                removeLabel="GIF törlése"
                image={
                  gif.picked && (
                    <img src={gif.picked.url} alt={name ? `${name} GIF` : 'GIF'} className="h-auto max-h-27 w-auto max-w-full" />
                  )
                }
                caption={gif.picked?.file.name}
                error={gif.error}
                onPick={(file) => void gif.pick(file)}
                onRemove={gif.clear}
              />
              <ImageTile
                title="Prefix kép"
                accept="image/png"
                inputLabel="Prefix kép fájl"
                pickLabel="Prefix kép kiválasztása"
                replaceLabel="Csere: prefix kép"
                removeLabel="Prefix kép törlése"
                image={prefix.picked && <PrefixImage url={prefix.picked.url} alt={name ? `${name} prefix kép` : 'Prefix kép'} />}
                caption={prefix.picked?.file.name}
                error={prefix.error}
                onPick={(file) => void prefix.pick(file)}
                onRemove={prefix.clear}
              />
            </div>
          )
        }}
      </RankForm>
    </>
  )
}
