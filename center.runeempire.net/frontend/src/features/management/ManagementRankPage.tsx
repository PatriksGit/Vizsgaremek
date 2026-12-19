import { faEye, faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'
import { flushSync } from 'react-dom'
import type { UseFormReturn } from 'react-hook-form'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useIsMobile } from '@/hooks/use-mobile'
import { MANAGEMENT_PAGES } from '@/features/app/nav'
import { useHere } from '@/hooks/useHere'
import { useLastError } from '@/hooks/useLastError'
import { ApiError } from '@/lib/api'
import { applyApiError } from '@/lib/applyApiError'
import { countFormat } from '@/lib/budapest'
import { blurAfterPointerClick } from '@/lib/focus'
import { toastError } from '@/lib/toastError'

import { ConfirmDialog } from './dialogs'
import { dangerButtonClass, ghostButtonClass, goldButtonClass, hintClass, secondaryButtonClass } from './look'
import { PageHeader } from './PageHeader'
import { barActionsClass, RankForm, StickyActions } from './RankForm'
import { useDeleteRank, useManagementRank, useRankSaving, useUpdateRank, type ManagementRank } from './ranksApi'
import { changedFields, rankErrorFields, rankFormValues, rankText, type RankFormValues } from './rankSchema'
import { StoredImageField } from './StoredImageField'
import { Card, LoadError } from './ui'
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
        <LoadFailed error={error} onRetry={() => void rank.refetch()} retrying={rank.isFetching} />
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
function LoadFailed({ error, onRetry, retrying }: { error: unknown; onRetry: () => void; retrying: boolean }) {
  if (error instanceof ApiError && error.status === 404) {
    return (
      <Card className="flex flex-col items-center gap-4 p-8 text-center">
        <p className="text-muted-foreground">Nincs ilyen rang.</p>
        <Link to={MANAGEMENT_PAGES.economy} onClick={blurAfterPointerClick} className={secondaryButtonClass}>
          Vissza a rangok listájához
        </Link>
      </Card>
    )
  }

  return (
    <Card>
      <LoadError message="Nem sikerült betölteni a rangot." onRetry={onRetry} retrying={retrying} />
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

  return (
    <RankForm
      defaults={rankFormValues(rank)}
      group={{ editable: false }}
      luckpermsColor={rank.luckpermsColor}
      previewImages={{ gifUrl: rank.gifUrl, prefixUrl: rank.prefixUrl }}
      onSubmit={save}
      footer={(form, busy, openPreview) => (
        <>
          <StickyActions>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              {/* Left of the bar from md; on phones it leaves the bar (below), away from Mentés. */}
              {!phone && <DeleteRank rank={rank} />}
              <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-4 gap-y-3 max-md:w-full">
                {/* Always mounted, only its content comes and goes: a live region that appears with its text is often not read. */}
                <p role="status" className="text-[13px] font-medium text-soft max-md:w-full">
                  {form.formState.isDirty && (
                    <span className="fade-in flex items-center gap-2">
                      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-primary" />
                      Nem mentett változások
                    </span>
                  )}
                </p>
                <div className={barActionsClass}>
                  {/* Back to what is stored now; nothing to take back while nothing changed. */}
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => form.reset(rankFormValues(rank))}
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
            </div>
          </StickyActions>
          {phone && (
            <div data-delete-block className="mt-8 border-t border-border pt-6">
              <DeleteRank rank={rank} />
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
  )
}

/** "Rang törlése", after "Biztosan?"; on success back to the list. */
function DeleteRank({ rank }: { rank: ManagementRank }) {
  const remove = useDeleteRank(rank.group)
  const navigate = useNavigate()
  const here = useHere()
  const leaveWhenGone = useLeaveWhenGone()
  const [confirming, setConfirming] = useState(false)

  // Awaited, not mutate()'s callbacks: those never run once the manager has gone Back, and a failure would stay unsaid.
  async function confirm() {
    try {
      await remove.mutateAsync()
      toast.success('Rang törölve.')
      if (here.current !== null) navigate(MANAGEMENT_PAGES.economy, { replace: true })
    } catch (failure) {
      setConfirming(false)
      if (!leaveWhenGone(failure)) toastError(failure)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        onClick={() => setConfirming(true)}
        className={dangerButtonClass}
      >
        <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
        Rang törlése
      </Button>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Rang törlése: ${rank.name}`}
        description={`${goneSentence(rank)} ${holdersSentence(rank.holders)} Ez nem vonható vissza.`}
        action="Törlés"
        danger
        pending={remove.isPending}
        onConfirm={confirm}
      />
    </>
  )
}

/** The first line of the delete confirm: only the images the rank really has are named as going. */
function goneSentence({ gifUrl, prefixUrl }: ManagementRank) {
  if (gifUrl && prefixUrl) return 'A rang lekerül a boltból, a GIF-je és a prefix képe is törlődik.'
  if (gifUrl) return 'A rang lekerül a boltból, a GIF-je is törlődik.'
  if (prefixUrl) return 'A rang lekerül a boltból, a prefix képe is törlődik.'
  return 'A rang lekerül a boltból.'
}

/** What a delete means for the players who hold the rank: only the shop listing goes, they keep the group in game. */
function holdersSentence(holders: number | null) {
  if (holders === null) return 'Most nem látszik, hány játékosnak van meg.'
  if (holders === 0) return 'Most egyik játékosnak sincs meg.'
  if (holders === 1) return '1 játékosnak most megvan: a játékban megtartja, amíg le nem jár.'
  return `${countFormat.format(holders)} játékosnak most megvan: a játékban megtartják, amíg le nem jár.`
}
