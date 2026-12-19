import { faHatWizard } from '@fortawesome/free-solid-svg-icons'
import { useRef, useState } from 'react'

import { BalanceBar } from '@/components/app/BalanceBar'
import { EmptyState } from '@/components/app/EmptyState'
import { LoadError } from '@/components/app/LoadError'
import { PageTitle } from '@/components/app/PageTitle'
import { Panel, panelLook } from '@/components/app/Panel'
import { Skeleton } from '@/components/ui/skeleton'
import { staggerDelay } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { useMyBalance, useMyStats } from '@/features/home/api'

import { type Rank, useMyRanks, useRanks } from './api'
import { isExtending, ownershipOf } from './dates'
import { PurchaseDialog } from './PurchaseDialog'
import { RankCard } from './RankCard'
import { RankDetailsDialog } from './RankDetailsDialog'
import { useNow } from './useNow'

/**
 * The cards arrive one after another, starting the moment they replace the
 * loading skeletons (a delay before the first would leave the area blank);
 * the stagger stops after six, so nobody waits.
 */
const CARD_STEP = 70

/**
 * The cards wrap by the room they have (owner, 2026-11-17): one column on a
 * phone, then two, three and four in a row (a 1920 px screen: 4 + 1, the last
 * row centred; a laptop 3 + 2 -- why: at 1440 px the fifth card stood alone), and never wider than 21rem (the owner: wider cards looked too
 * wide). A card is kept at ~300 px or more -- why: the in-game look stays on
 * one line (head, the widest prefix and a 16-character name) and shrinks to
 * fit, and narrower it would get unreadably small (review 2026-11-17). A
 * container query, so the sidebar's width counts.
 */
const listClass = '@container'
const rowClass = 'flex flex-wrap justify-center gap-5'
const cellClass =
  'w-full @min-[40rem]:w-[calc((100%-1.25rem)/2)] @min-[40rem]:max-w-84 @min-[58rem]:w-[calc((100%-2.5rem)/3)] @min-[84rem]:w-[calc((100%-3.75rem)/4)]'

/**
 * One dialog's rank. The dialog keeps the rank's group (and the purchase its duration), not the rank: a refetch (a new
 * price) reaches an open dialog, and a rank or duration taken off sale closes it (R1, RP1). A closing dialog keeps
 * showing the last rank it had until its exit animation ends, never an empty frame or a 0-rune price (UI-N2, V3).
 */
function useRankDialog(ranks: Rank[] | undefined) {
  const [shown, setShown] = useState<{ group: string; days?: number; open: boolean } | null>(null)
  const live =
    ranks?.find(
      (rank) => rank.group === shown?.group && (shown.days === undefined || rank.prices.some((price) => price.days === shown.days)),
    ) ?? null
  const [last, setLast] = useState(live)
  // Adjusting state while rendering (React's "storing information from previous renders"), not a ref read in render.
  if (live !== null && live !== last) setLast(live)

  return {
    rank: shown ? (live ?? last) : null,
    days: shown?.days ?? 0,
    open: shown?.open === true,
    /** Still sold (for these days): a dialog about something off sale closes. */
    onSale: live !== null,
    show: (group: string, days?: number) => setShown({ group, days, open: true }),
    close: () => setShown((current) => current && { ...current, open: false }),
    /** The exit animation has finished: the rank can go. */
    closed: () => setShown(null),
  }
}

/** A rank card's own shape while the ranks load (the banner, the name, the in-game look, the price and the button). */
function LoadingCard() {
  return (
    <div className={cn(cellClass, panelLook, 'flex flex-col overflow-hidden p-0')}>
      <Skeleton className="aspect-5/2 rounded-none" />
      <div className="flex flex-col items-center gap-4 p-4 sm:px-5">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-16.5 w-full rounded-xl" />
        <Skeleton className="h-4 w-40" />
        <Skeleton className="mt-1 h-12.5 w-full rounded-xl" />
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-12 w-full rounded-xl" />
      </div>
    </div>
  )
}

/**
 * The rank shop (owner's design, Claude Design "Asztali – Rangok"): every rank
 * on sale as a card, "Mit kapsz?" for its text, and the purchase dialog. The
 * ranks come from GET /api/ranks (the database), the balance from GET
 * /api/me/stats and what the player has of each rank from GET /api/me/ranks.
 */
export function RanksPage() {
  const { data: ranks, isFetched: ranksFetched, isFetching, refetch } = useRanks()
  const { data: mine } = useMyRanks()
  const balance = useMyBalance()
  // Failed = answered without data. Not isError: TanStack v5 makes a refetch of a failed query without data
  // pending again, which swapped "Újrapróbálás" for skeletons mid-retry (review 2026-11-17).
  const ranksFailed = !ranks && ranksFetched
  // The server decides what sells, so the season and the expiry follow its clock, not a device clock that may be days off.
  const { data: stats, dataUpdatedAt } = useMyStats()
  const now = new Date(useNow().getTime() + (stats ? stats.answeredAt - dataUpdatedAt : 0))
  const details = useRankDialog(ranks)
  const purchase = useRankDialog(ranks)
  // The bar keeps the old balance until the purchase popup is gone, so the runes are seen leaving, not behind the popup.
  const [barBalance, setBarBalance] = useState(balance)
  if (purchase.rank === null && barBalance !== balance) setBarBalance(balance)
  /** A new one for every opened purchase popup, and the same for each press of Igen in it (useBuyRank). */
  const [purchaseId, setPurchaseId] = useState('')
  /**
   * The ids of the purchases nobody told the end of, by rank and days. Asked for again, also after Mégse, it is the same
   * purchase, so it is never charged twice (like Átutalás).
   */
  const unresolved = useRef(new Map<string, string>())
  // The "Mit kapsz?" button that opened the details, and where the purchase's
  // focus goes back to: a purchase started in the details returns to that
  // button, since the one that opened it is gone by then (review 2026-11-17,
  // F1). Refs, not state: they must outlive the closing purchase.
  const detailsTrigger = useRef<HTMLElement | null>(null)
  const purchaseReturn = useRef<HTMLElement | null>(null)

  // Any card with a season or owned line: the others keep its place, so the cards stay alike.
  const statusRow = ranks?.some((rank) => rank.seasonEndsAt !== null || isExtending(ownershipOf(rank, mine, now))) ?? false

  const buy = (rank: Rank, days: number, fromDetails = false) => {
    purchaseReturn.current = fromDetails ? detailsTrigger.current : null
    details.close()
    setPurchaseId(unresolved.current.get(`${rank.group} ${days}`) ?? crypto.randomUUID())
    purchase.show(rank.group, days)
  }

  return (
    <div className="flex flex-col gap-5">
      <PageTitle>Rangok</PageTitle>

      <BalanceBar balance={barBalance} sticky />

      {ranks?.length === 0 ? (
        // A fresh database, or every rank removed in the management section.
        <Panel as="section" className="flex flex-col">
          <EmptyState icon={faHatWizard} title="Most nincs megvásárolható rang" text="Nézz vissza később." />
        </Panel>
      ) : ranks ? (
        <div className={listClass}>
          <ul className={rowClass}>
            {ranks.map((rank, index) => (
              <li key={rank.group} className={cn(cellClass, 'flex')}>
                <RankCard
                  enterDelay={staggerDelay(index, CARD_STEP)}
                  rank={rank}
                  statusRow={statusRow}
                  ownership={ownershipOf(rank, mine, now)}
                  now={now}
                  onDetails={(trigger) => {
                    detailsTrigger.current = trigger
                    details.show(rank.group)
                  }}
                  onBuy={(days) => buy(rank, days)}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : ranksFailed ? (
        <Panel as="section" className="p-0">
          <LoadError message="A rangokat most nem sikerült betölteni." onRetry={() => void refetch()} retrying={isFetching} />
        </Panel>
      ) : (
        <div className={listClass} aria-busy="true">
          <span className="sr-only">betöltés…</span>
          <div className={rowClass}>
            {[0, 1, 2, 3].map((index) => (
              <LoadingCard key={index} />
            ))}
          </div>
        </div>
      )}

      <RankDetailsDialog
        rank={details.rank}
        mine={mine}
        balance={balance}
        now={now}
        open={details.open && details.onSale}
        onClose={details.close}
        onClosed={details.closed}
        onBuy={(days) => details.rank && buy(details.rank, days, true)}
      />
      <PurchaseDialog
        rank={purchase.rank}
        days={purchase.days}
        purchaseId={purchaseId}
        mine={mine}
        balance={balance}
        now={now}
        open={purchase.open}
        onSale={purchase.onSale}
        onClose={purchase.close}
        onAnswer={(known) => {
          const asked = `${purchase.rank?.group} ${purchase.days}`
          if (known) unresolved.current.delete(asked)
          else unresolved.current.set(asked, purchaseId)
        }}
        onClosed={purchase.closed}
        finalFocus={() => purchaseReturn.current ?? true}
      />
    </div>
  )
}
