import { useRef, useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button, buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { MANAGEMENT_PAGES } from '@/features/app/nav'
import { applyApiError } from '@/features/auth/errors'
import { ApiError, formMessage } from '@/lib/api'
import { blurAfterPointerClick } from '@/lib/focus'
import { useLastError } from '@/lib/lastError'
import { toastError } from '@/lib/toastError'
import { cn } from '@/lib/utils'

import { BackToRanks, RankForm } from './RankForm'
import { GifField, PrefixField } from './RankImageFields'
import { RankLivePreview } from './RankLivePreview'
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

/** The bottom row's buttons (the canvas's 44 px row; 40 px from md like the site's other form buttons). */
const rowButton = 'h-11 rounded-full px-5 font-bold md:h-10'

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
      <BackToRanks />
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

/** The cards' outlines while the rank loads: the form's column and the preview's. */
function Loading() {
  return (
    <div aria-busy="true">
      <span className="sr-only">Betöltés…</span>
      <div aria-hidden="true" className="grid items-start gap-4 lg:grid-cols-5">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-3">
          {[0, 1, 2].map((card) => (
            <Card key={card} className="flex flex-col gap-4 p-5">
              <Skeleton className="h-6 w-36" />
              <div className="grid gap-4 md:grid-cols-2 md:gap-x-5">
                <Skeleton className="h-11 rounded-lg md:h-10" />
                <Skeleton className="h-11 rounded-lg md:h-10" />
              </div>
            </Card>
          ))}
        </div>
        <Skeleton className="h-120 rounded-2xl lg:col-span-2" />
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
        <Link to={MANAGEMENT_PAGES.ranks} onClick={blurAfterPointerClick} className={cn(buttonVariants({ variant: 'outline' }), rowButton)}>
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
 * The stored rank (artboard RankEdit): the cards with the live preview, the two images in the Képek card, which upload
 * at once through their own endpoints, and the bottom row "Rang törlése" | "Elvetés" "Mentés". The form is filled once:
 * an upload's answer refreshes the previews, never the typed text.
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
      onSubmit={save}
      preview={(values) => (
        <RankLivePreview
          values={values}
          group={rank.group}
          luckpermsColor={rank.luckpermsColor}
          gifUrl={rank.gifUrl}
          prefixUrl={rank.prefixUrl}
        />
      )}
      footer={(form, busy) => (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <DeleteRank rank={rank} />
          <div className="flex flex-wrap items-center gap-2.5 max-sm:w-full max-sm:*:flex-1">
            {/* Back to the saved values (the last answer); nothing to take back while nothing changed. */}
            <Button type="button" variant="outline" onClick={() => form.reset()} disabled={busy || !form.formState.isDirty} className={rowButton}>
              Elvetés
            </Button>
            <Button type="submit" disabled={busy} className={cn(rowButton, 'px-6 font-extrabold')}>
              {busy ? 'Mentés…' : 'Mentés'}
            </Button>
          </div>
        </div>
      )}
    >
      <div className="grid gap-6 md:grid-cols-2 md:gap-x-5">
        <GifField rank={rank} />
        <PrefixField rank={rank} />
      </div>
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
        variant="outline"
        onClick={() => setConfirming(true)}
        className={cn(rowButton, 'border-danger/50 text-danger hover:bg-danger/10 hover:text-danger max-sm:w-full')}
      >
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
