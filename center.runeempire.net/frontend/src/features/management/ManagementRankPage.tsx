import { faEye, faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useRef, useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { MANAGEMENT_PAGES } from '@/features/app/nav'
import { applyApiError } from '@/features/auth/errors'
import { ApiError, formMessage } from '@/lib/api'
import { blurAfterPointerClick } from '@/lib/focus'
import { useLastError } from '@/lib/lastError'
import { toastError } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import { dangerButtonClass, ghostButtonClass, goldButtonClass, secondaryButtonClass } from './look'
import { barActionsClass, RankForm } from './RankForm'
import { GifField, PrefixField } from './RankImageFields'
import { rankFormValues, rankText, type RankFormValues } from './rankSchema'
import { useDeleteRank, useManagementRank, useUpdateRank, type ManagementRank } from './ranksApi'
import { Card, PageTitle } from './ui'
import { useLeaveWhenGone } from './useLeaveWhenGone'

/** The backend's keys on the form's fields (the group is never sent). */
const fieldFor = {
  name: 'name',
  details: 'details',
  price_30: 'price30',
  price_90: 'price90',
  season_ends_on: 'seasonEndsOn',
  color: 'color',
} as const

/** /management/rangok/:group: one rank's edit page. Keyed by the group, so another rank's page starts afresh. */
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

  return (
    <>
      <PageTitle title={rank.data?.name ?? 'Rang'} />
      {/* Only an answer received on THIS arrival fills the form (it is filled once): a cached one from an earlier
          visit may be another manager's edit behind, and saving it would write the old values back (review A2-2).
          Not isFetchedAfterMount alone: it also counts a failed fetch, which would open the cached copy. A later
          failed refetch keeps the data and its time, so an open editor (and its typed text) stays. */}
      {fresh && rank.data ? (
        <Editor rank={rank.data} />
      ) : rank.isFetchedAfterMount ? (
        <LoadFailed error={error} />
      ) : (
        <Loading />
      )}
    </>
  )
}

/** The cards' outlines while the rank loads: the left column's three cards and the tall "Mit kap a játékos?". */
function Loading() {
  return (
    <div aria-busy="true">
      <span className="sr-only">Betöltés…</span>
      <div aria-hidden="true" className="grid items-stretch gap-4 md:gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4 md:gap-5">
          {[0, 1, 2].map((card) => (
            <Card key={card} className="flex flex-col gap-4.5 p-5">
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

/** A 404 (the group's ranks.not_found, or the generic not_found of an address outside the pattern), or another failure. */
function LoadFailed({ error }: { error: unknown }) {
  if (error instanceof ApiError && error.status === 404) {
    return (
      <Card className="flex flex-col items-center gap-4 p-8 text-center">
        <p className="text-muted-foreground">Nincs ilyen rang.</p>
        <Link to={MANAGEMENT_PAGES.ranks} onClick={blurAfterPointerClick} className={secondaryButtonClass}>
          Vissza a rangok listájához
        </Link>
      </Card>
    )
  }

  return (
    <p role="alert" className="text-center text-muted-foreground">
      {formMessage(error, 'A rangot most nem sikerült betölteni.')}
    </p>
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
  const leaveWhenGone = useLeaveWhenGone()

  async function save(values: RankFormValues, form: UseFormReturn<RankFormValues>) {
    // The fields as they stood when Mentés was pressed (raw, before zod's trim): one typed further while the save is
    // on its way keeps its text (review A2-5).
    const sent = form.getValues()
    try {
      const answer = await update.mutateAsync(rankText(values))
      toast.success('Rang elmentve.')
      // Read BEFORE the reset, which overwrites every field with the answer.
      const typed = form.getValues()
      form.reset(rankFormValues(answer))
      for (const field of Object.keys(sent) as Array<keyof RankFormValues>) {
        if (typed[field] !== sent[field]) form.setValue(field, typed[field], { shouldDirty: true })
      }
    } catch (failure) {
      if (leaveWhenGone(failure)) return
      applyApiError(failure, form.setError, fieldFor)
    }
  }

  return (
    <RankForm
      defaults={rankFormValues(rank)}
      group={{ editable: false }}
      luckpermsColor={rank.luckpermsColor}
      previewImages={{ gifUrl: rank.gifUrl, prefixUrl: rank.prefixUrl }}
      onSubmit={save}
      footer={(form, busy, openPreview) => (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* First in the DOM (left on desktop); on phones CSS order puts it last, on a full-width row of its own. */}
          <DeleteRank rank={rank} />
          <div className={barActionsClass}>
            {/* Back to the saved values (the last answer); nothing to take back while nothing changed. */}
            <Button
              type="button"
              variant="ghost"
              onClick={() => form.reset()}
              disabled={busy || !form.formState.isDirty}
              className={ghostButtonClass}
            >
              Elvetés
            </Button>
            <Button type="button" variant="ghost" onClick={openPreview} className={secondaryButtonClass}>
              <FontAwesomeIcon icon={faEye} aria-hidden="true" />
              Előnézet
            </Button>
            <Button type="submit" disabled={busy} className={goldButtonClass}>
              {busy ? 'Mentés…' : 'Mentés'}
            </Button>
          </div>
        </div>
      )}
    >
      {() => (
        <div className="grid flex-1 grid-cols-2 gap-4">
          <GifField rank={rank} />
          <PrefixField rank={rank} />
        </div>
      )}
    </RankForm>
  )
}

const confirmButtons = 'h-11 rounded-full px-5 font-bold'

/** "Rang törlése", after "Biztosan?"; on success back to the list. */
function DeleteRank({ rank }: { rank: ManagementRank }) {
  const remove = useDeleteRank(rank.group)
  const navigate = useNavigate()
  const leaveWhenGone = useLeaveWhenGone()
  const [confirming, setConfirming] = useState(false)
  // isPending updates only after a render: a double click must not send two DELETEs.
  const sending = useRef(false)

  function confirm() {
    if (sending.current) return
    sending.current = true
    remove.mutate(undefined, {
      onSettled: () => {
        sending.current = false
      },
      onSuccess: () => {
        toast.success('Rang törölve.')
        navigate(MANAGEMENT_PAGES.ranks, { replace: true })
      },
      onError: (failure) => {
        setConfirming(false)
        if (!leaveWhenGone(failure)) toastError(failure)
      },
    })
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        onClick={() => setConfirming(true)}
        className={cn(dangerButtonClass, 'max-md:order-last max-md:w-full')}
      >
        <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
        Rang törlése
      </Button>

      <AlertDialog open={confirming} onOpenChange={(next) => !next && !remove.isPending && setConfirming(false)}>
        <AlertDialogContent className="gap-4 p-6 text-left sm:max-w-115">
          <AlertDialogTitle className="font-heading text-xl font-bold wrap-anywhere">
            {`Biztosan törlöd a(z) ${rank.name} rangot?`}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-soft">Ez nem vonható vissza.</AlertDialogDescription>
          <div className="flex justify-end gap-2.5">
            <AlertDialogCancel variant="outline" disabled={remove.isPending} className={confirmButtons}>
              Mégse
            </AlertDialogCancel>
            <Button
              type="button"
              onClick={confirm}
              disabled={remove.isPending}
              className={cn(confirmButtons, 'bg-danger text-background hover:bg-danger/85')}
            >
              {remove.isPending ? 'Törlés…' : 'Törlés'}
            </Button>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
