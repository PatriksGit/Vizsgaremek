import { faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'
import { flushSync } from 'react-dom'
import type { UseFormReturn } from 'react-hook-form'
import { useParams } from 'react-router'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useIsMobile } from '@/hooks/use-mobile'
import { MANAGEMENT_PAGES } from '@/features/app/nav'
import { useHere } from '@/hooks/useHere'
import { useLastError } from '@/hooks/useLastError'
import { ApiError } from '@/lib/api'
import { applyApiError } from '@/lib/applyApiError'
import { toastError } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import { Card, LoadError, NotFoundCard } from './cards'
import { DeleteRankDialog } from './DeleteRankDialog'
import { dangerButtonClass, ghostButtonClass, hintClass } from './look'
import { PageHeader } from './PageHeader'
import { RankActions, StickyActions } from './RankActions'
import { RankForm } from './RankForm'
import { changedFields, rankErrorFields, rankFormValues, rankText } from './rankFormValues'
import { useManagementRank, useRankSaving, useUpdateRank, type ManagementRank } from './ranksApi'
import type { RankFormValues } from './rankSchema'
import { StoredImageField } from './StoredImageField'
import { useLeaveWhenGone } from './useLeaveWhenGone'

/** /management/gazdasag/rangok/:group: one rank's edit page. Keyed by the group, so another rank's page starts afresh. */
export function ManagementRankPage() {
  const { group = '' } = useParams()
  return <RankPage key={group} group={group} />
}

function RankPage({ group }: { group: string }) {
  const rank = useManagementRank(group)
  // TanStack v5 clears `error` while a query without data asks again (a focus): keep the last failure meanwhile (A2-3).
  const error = useLastError(rank)
  // When this page arrived, decided once. Only data answered since then fills the form.
  const [arrivedAt] = useState(Date.now)
  const fresh = rank.data !== undefined && rank.dataUpdatedAt >= arrivedAt
  // Opened again while its own save is on the way: the rank just asked may be from before that save, so wait for it.
  const saving = useRankSaving(group)
  const [waiting, setWaiting] = useState(saving)
  if (waiting && !saving) setWaiting(false)

  return (
    <>
      <PageHeader
        title={rank.data?.name ?? 'Rang'}
        heading={rank.data && <RankHeading rank={rank.data} />}
        back={{ to: MANAGEMENT_PAGES.economy, label: 'Gazdaság' }}
      />
      {/* Only an answer received on THIS arrival fills the form (it is filled once): a cached one from an earlier
          visit may be another manager's edit behind, and saving it would write the old values back (review A2-2).
          Not isFetchedAfterMount alone: it also counts a failed fetch, which would open the cached copy. A later
          failed refetch keeps the data and its time, so an open editor (and its typed text) stays. */}
      {waiting ? (
        <Loading />
      ) : fresh && rank.data ? (
        <Editor rank={rank.data} />
      ) : rank.isFetchedAfterMount ? (
        <LoadFailed error={error} query={rank} />
      ) : (
        <Loading />
      )}
    </>
  )
}

/** The left column's cards while the rank loads, each about as tall as the card that takes its place. */
const LOADING_CARDS = ['min-h-65', 'min-h-105', 'min-h-72']

/** The cards' outlines while the rank loads: the left column's three cards and the tall "Mit kap a játékos?". */
function Loading() {
  return (
    <div aria-busy="true">
      <span className="sr-only">Betöltés…</span>
      <div aria-hidden="true" className="grid items-stretch gap-4 md:gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4 md:gap-5">
          {LOADING_CARDS.map((height) => (
            <Card key={height} className={cn('flex flex-col gap-4.5 p-5', height)}>
              <Skeleton className="h-5 w-32" />
              <div className="grid gap-4 sm:grid-cols-2">
                <Skeleton className="h-11 rounded-[10px]" />
                <Skeleton className="h-11 rounded-[10px]" />
              </div>
            </Card>
          ))}
        </div>
        <Card className="flex min-h-80 flex-col gap-4.5 p-5">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="min-h-65 flex-1 rounded-[10px]" />
        </Card>
      </div>
    </div>
  )
}

/** The header's h1 for a loaded rank: its prefix image (when it has one) before its name. */
function RankHeading({ rank }: { rank: ManagementRank }) {
  return (
    <>
      {rank.prefixUrl && <img src={rank.prefixUrl} alt="" className="h-6.5 w-auto shrink-0 [image-rendering:pixelated]" />}
      <span className="min-w-0">{rank.name}</span>
    </>
  )
}

/** A 404 (the group's ranks.not_found, or the generic not_found of an address outside the pattern), or another failure. */
function LoadFailed({ error, query }: { error: unknown; query: ReturnType<typeof useManagementRank> }) {
  if (error instanceof ApiError && error.status === 404) {
    return <NotFoundCard text="Nincs ilyen rang." to={MANAGEMENT_PAGES.economy} label="Vissza a rangok listájához" />
  }

  return (
    <Card>
      <LoadError message="Nem sikerült betölteni a rangot." query={query} />
    </Card>
  )
}

/**
 * The stored rank (artboards RangSzerkeszto, RangSzerkesztoSzezon, MobilRangSzerkeszto): the cards, the two image tiles
 * in the Képek card, which upload and remove at once through their own endpoints, and the bottom bar "Rang törlése" |
 * "Elvetés" "Előnézet" "Mentés". The form is filled once: an upload's answer refreshes the tiles and the preview, never
 * the typed text.
 */
function Editor({ rank }: { rank: ManagementRank }) {
  const update = useUpdateRank(rank.group)
  const here = useHere()
  const leaveWhenGone = useLeaveWhenGone()
  const phone = useIsMobile()
  const [deleting, setDeleting] = useState(false)

  async function save(values: RankFormValues, form: UseFormReturn<RankFormValues>) {
    // The fields as they stood when Mentés was pressed (raw, before zod's trim): one typed further while the save is
    // on its way keeps its text (review A2-5). A deep copy compared by value: getValues() is shallow, so `prices` would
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
      // Read BEFORE the reset, which overwrites every field with the answer.
      const typed = structuredClone(form.getValues())
      const changed = changedFields(sent, typed)
      // The reset gives the price rows new ids (React replaces their inputs) and the backend's order (by days): the field
      // being typed in gets the focus back, in the row of the same days.
      const [, focusedRow, part] = /^prices\.(\d)\.(\w+)$/.exec(document.activeElement?.getAttribute('name') ?? '') ?? []
      flushSync(() => {
        form.reset(rankFormValues(answer))
        for (const field of changed) form.setValue(field, typed[field], { shouldDirty: true })
      })
      if (part) {
        const days = Number(typed.prices[Number(focusedRow)].days)
        const row = changed.includes('prices') ? focusedRow : answer.prices.findIndex((price) => price.days === days)
        document.getElementsByName(`prices.${row}.${part}`)[0]?.focus()
      }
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
            <div className="grid flex-1 grid-cols-2 gap-4">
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
