import { useState } from 'react'
import { useParams } from 'react-router'

import { Skeleton } from '@/components/ui/skeleton'
import { MANAGEMENT_PAGES } from '@/config/nav'
import { Card, LoadError, NotFoundCard } from '@/features/management/shared/cards'
import { PageHeader } from '@/features/management/shared/PageHeader'
import { useLastError } from '@/hooks/useLastError'
import { hasStatus } from '@/lib/api'
import { cn } from '@/lib/utils'

import { RankEditor } from './RankEditor'
import { useManagementRank, useRankSaving, type ManagementRank } from './ranksApi'

/** /management/gazdasag/rangok/:group: one rank's edit page. Keyed by the group, so another rank's page starts afresh. */
export function ManagementRankPage() {
  const { group = '' } = useParams()
  return <RankPage key={group} group={group} />
}

function RankPage({ group }: { group: string }) {
  const rank = useManagementRank(group)
  // TanStack v5 clears `error` while a query without data asks again (a focus): keep the last failure meanwhile.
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
          visit may be another manager's edit behind, and saving it would write the old values back.
          Not isFetchedAfterMount alone: it also counts a failed fetch, which would open the cached copy. A later
          failed refetch keeps the data and its time, so an open editor (and its typed text) stays. */}
      {waiting ? (
        <Loading />
      ) : fresh && rank.data ? (
        <RankEditor rank={rank.data} />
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

/**
 * The header's h1 for a loaded rank: its prefix image (when it has one) before its name, or above it where both do not
 * fit in one line (a large text size on a phone left the name one letter wide).
 */
function RankHeading({ rank }: { rank: ManagementRank }) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-3">
      {rank.prefixUrl && (
        <img src={rank.prefixUrl} alt="" className="h-6.5 w-auto max-w-full object-contain [image-rendering:pixelated]" />
      )}
      <span className="min-w-0">{rank.name}</span>
    </span>
  )
}

/** A 404 (the group's ranks.not_found, or the generic not_found of an address outside the pattern), or another failure. */
function LoadFailed({ error, query }: { error: unknown; query: ReturnType<typeof useManagementRank> }) {
  if (hasStatus(error, 404)) {
    return <NotFoundCard text="Nincs ilyen rang." to={MANAGEMENT_PAGES.economy} label="Vissza a rangok listájához" />
  }

  return (
    <Card>
      <LoadError message="Nem sikerült betölteni a rangot." query={query} />
    </Card>
  )
}
