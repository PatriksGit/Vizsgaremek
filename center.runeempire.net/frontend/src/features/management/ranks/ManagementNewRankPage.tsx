import type { UseFormReturn } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'

import { MANAGEMENT_PAGES, managementRankPage } from '@/config/nav'
import { ghostButtonClass, imageTilesClass } from '@/features/management/shared/look'
import { PageHeader } from '@/features/management/shared/PageHeader'
import { useHere } from '@/hooks/useHere'
import { ApiError } from '@/lib/api'
import { applyApiError } from '@/lib/applyApiError'
import { blurAfterPointerClick } from '@/lib/focus'
import { toastError } from '@/lib/toastError'

import { RankActions, StickyActions } from './RankActions'
import { RankForm } from './RankForm'
import { rankErrorFields, rankFormValues, rankText } from './rankFormValues'
import { checkedGif, checkedPrefix } from './rankImages'
import { ImageTile, TileImage } from './RankImageTile'
import { useCreateRank } from './ranksApi'
import type { RankFormValues } from './rankSchema'
import { usePickedImage } from './usePickedImage'

/**
 * /management/gazdasag/uj-rang (artboards UjRang, MobilUjRang): a new rank, its GIF and prefix (both optional: a rank may have no
 * GIF, owner 2026-12-03) picked before the one multipart POST; the same cards as the edit page, a picked image shown in
 * its tile ("Eltávolítás" clears the pick) and in the preview. "Elvetés" leads back to the ranks list.
 */
export function ManagementNewRankPage() {
  const create = useCreateRank()
  const navigate = useNavigate()
  // A rank created after the manager moved on does not pull them back.
  const here = useHere()
  const gif = usePickedImage(checkedGif)
  const prefix = usePickedImage(checkedPrefix)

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
        isNew
        // No rank yet: no LuckPerms colour to show (the site gold in that mode), the picked files' local previews.
        luckpermsColor={null}
        previewImages={{ gifUrl: gif.picked?.url ?? null, prefixUrl: prefix.picked?.url ?? null }}
        onSubmit={save}
        footer={(_form, busy, openPreview) => (
          <StickyActions>
            <RankActions
              submit="Létrehozás"
              busy={busy}
              disabled={busy || gif.checking || prefix.checking}
              openPreview={openPreview}
              discard={
                <Link to={MANAGEMENT_PAGES.economy} onClick={blurAfterPointerClick} className={ghostButtonClass}>
                  Elvetés
                </Link>
              }
            />
          </StickyActions>
        )}
      >
        {(values) => {
          // The picked images are named after the rank as typed ("Vip GIF").
          const name = values.name.trim()
          return (
            <div className={imageTilesClass}>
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
