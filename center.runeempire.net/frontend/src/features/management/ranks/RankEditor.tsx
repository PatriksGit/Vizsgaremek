import { faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'
import { flushSync } from 'react-dom'
import type { UseFormReturn } from 'react-hook-form'
import { toast } from 'sonner'

import { hintClass } from '@/components/app/fieldText'
import { Button } from '@/components/ui/button'
import { dangerButtonClass, ghostButtonClass, imageTilesClass } from '@/features/management/shared/look'
import { useHere } from '@/hooks/useHere'
import { useIsMobile } from '@/hooks/useMediaQuery'
import { applyApiError } from '@/lib/applyApiError'
import { toastError } from '@/lib/toastError'

import { DeleteRankDialog } from './DeleteRankDialog'
import { RankActions, StickyActions } from './RankActions'
import { RankForm } from './RankForm'
import { changedFields, rankErrorFields, rankFormValues, rankText } from './rankFormValues'
import { useUpdateRank, type ManagementRank } from './ranksApi'
import type { RankFormValues } from './rankSchema'
import { StoredImageField } from './StoredImageField'
import { useLeaveWhenGone } from './useLeaveWhenGone'

/**
 * The form after a save: the stored rank, and over it what was typed since the save was sent (`sent`: the form as it
 * stood then).
 */
function refill(form: UseFormReturn<RankFormValues>, stored: ManagementRank, sent: RankFormValues) {
  // Read BEFORE the reset, which overwrites every field.
  const typed = structuredClone(form.getValues())
  const changed = changedFields(sent, typed)
  // The reset gives the price rows new ids (React replaces their inputs) and the backend's order (by days): the field
  // being typed in gets the focus back, in the row of the same days.
  const [, focusedRow, part] = /^prices\.(\d)\.(\w+)$/.exec(document.activeElement?.getAttribute('name') ?? '') ?? []
  flushSync(() => {
    form.reset(rankFormValues(stored))
    for (const field of changed) form.setValue(field, typed[field], { shouldDirty: true })
  })
  if (part) {
    const days = Number(typed.prices[Number(focusedRow)].days)
    const row = changed.includes('prices') ? focusedRow : stored.prices.findIndex((price) => price.days === days)
    document.getElementsByName(`prices.${row}.${part}`)[0]?.focus()
  }
}

/**
 * The stored rank (artboards RangSzerkeszto, RangSzerkesztoSzezon, MobilRangSzerkeszto): the cards, the two image tiles
 * in the Képek card, which upload and remove at once through their own endpoints, and the bottom bar "Rang törlése" |
 * "Elvetés" "Előnézet" "Mentés". The form is filled once: an upload's answer refreshes the tiles and the preview, never
 * the typed text.
 */
export function RankEditor({ rank }: { rank: ManagementRank }) {
  const update = useUpdateRank(rank.group)
  const here = useHere()
  const leaveWhenGone = useLeaveWhenGone()
  const phone = useIsMobile()
  const [deleting, setDeleting] = useState(false)

  async function save(values: RankFormValues, form: UseFormReturn<RankFormValues>) {
    // The fields as they stood when Mentés was pressed (raw, before zod's trim): one typed further while the save is
    // on its way keeps its text. A deep copy compared by value: getValues() is shallow, so `prices` would
    // be the very array a row edit changes in place, and a price typed meanwhile would never look changed.
    const sent = structuredClone(form.getValues())
    // The save replaces every field, so one the manager did not touch goes as it is stored now (`rank` follows the
    // refetches): the form still holds what it was filled with, which may be another manager's edit behind.
    const touched = changedFields(form.formState.defaultValues as RankFormValues, sent)
    const mine = Object.fromEntries(touched.map((field) => [field, values[field]]))
    const saved: RankFormValues = { ...rankFormValues(rank), ...mine }
    try {
      const answer = await update.mutateAsync(rankText(saved))
      toast.success('Rang elmentve.')
      // The page is left: the focus is on another page now, and that one's price fields have the same names.
      if (here.current === null) return
      refill(form, answer, sent)
    } catch (failure) {
      if (leaveWhenGone(failure)) return
      // Once the page is left its fields can say nothing: a toast does.
      if (here.current === null) return toastError(failure)
      applyApiError(failure, form.setError, rankErrorFields(saved))
    }
  }

  const deleteButton = (
    <Button type="button" variant="ghost" onClick={() => setDeleting(true)} className={dangerButtonClass}>
      <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
      Rang törlése
    </Button>
  )

  return (
    <>
      <RankForm
        defaults={rankFormValues(rank)}
        luckpermsColor={rank.luckpermsColor}
        previewImages={{ gifUrl: rank.gifUrl, prefixUrl: rank.prefixUrl }}
        onSubmit={save}
        footer={(form, busy, openPreview) => (
          <>
            <StickyActions>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                {/* Left of the bar from md; on phones it leaves the bar (below), away from Mentés. */}
                {!phone && deleteButton}
                <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-4 gap-y-1.5 max-md:w-full">
                  {/* Always mounted, only its content comes and goes: a live region that appears with its text is often not
                      read. Phones keep its line, so the buttons do not move at the first typed letter. */}
                  <p role="status" className="text-[13px] font-medium text-soft max-md:min-h-5 max-md:w-full">
                    {form.formState.isDirty && (
                      <span className="fade-in flex items-center gap-2">
                        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-primary" />
                        {/* From md to lg there is no room beside the buttons: the dot alone. */}
                        <span className="md:max-lg:sr-only">Nem mentett változások</span>
                      </span>
                    )}
                  </p>
                  <RankActions
                    submit="Mentés"
                    busy={busy}
                    openPreview={openPreview}
                    discard={
                      // Back to what is stored now; nothing to take back while nothing changed.
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => form.reset(rankFormValues(rank))}
                        disabled={busy || !form.formState.isDirty}
                        focusableWhenDisabled
                        className={ghostButtonClass}
                      >
                        Elvetés
                      </Button>
                    }
                  />
                </div>
              </div>
            </StickyActions>
            {phone && (
              <div data-delete-block className="mt-8 border-t border-border pt-6">
                {deleteButton}
              </div>
            )}
          </>
        )}
      >
        {() => (
          <>
            <p className={hintClass}>A képek azonnal mentődnek, a Mentés gombtól függetlenül.</p>
            <div className={imageTilesClass}>
              <StoredImageField rank={rank} part="gif" />
              <StoredImageField rank={rank} part="prefix" />
            </div>
          </>
        )}
      </RankForm>
      <DeleteRankDialog rank={rank} open={deleting} onClose={() => setDeleting(false)} />
    </>
  )
}
