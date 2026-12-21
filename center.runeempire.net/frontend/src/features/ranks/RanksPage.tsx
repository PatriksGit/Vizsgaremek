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
import { useMyBalance } from '@/features/home/api'
import { useUnanswered } from '@/features/runes/unanswered'

import { type Rank, useMyRanks, useRanks } from './api'
import { hasStatus, ownershipOf } from './ownership'
import { PurchaseDialog } from './PurchaseDialog'
import type { SentPurchase } from './PurchasePopup'
import { RankCard } from './RankCard'
import { RankDetailsDialog } from './RankDetailsDialog'
import { RankInfo } from './RankInfo'
import { useRankDialog } from './useRankDialog'
import { useServerNow } from './useServerNow'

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
 * fit, and narrower it would get unreadably small. A
 * container query, so the rail's width counts.
 */
const listClass = '@container'
const rowClass = 'flex flex-wrap justify-center gap-5'
const cellClass =
  'w-full @min-[40rem]:w-[calc((100%-1.25rem)/2)] @min-[40rem]:max-w-84 @min-[58rem]:w-[calc((100%-2.5rem)/3)] @min-[84rem]:w-[calc((100%-3.75rem)/4)]'

/** A rank card's own shape while the ranks load (the banner, the name, the in-game look, the price and the button). */
function LoadingCard() {
  return (
    <div className={cn(cellClass, panelLook, 'flex flex-col overflow-hidden p-0')}>
      <div className="mt-0.75 border-b border-border p-2">
        <Skeleton className="aspect-5/2" />
      </div>
      <div className="flex flex-col items-center gap-3 p-4 sm:px-5">
        {/* Side by side the cards keep a status line's room under the name as soon as one of them has it. */}
        <Skeleton className="h-7.5 w-32 @min-[40rem]:mb-7" />
        <Skeleton className="h-16.5 w-full rounded-xl" />
        <Skeleton className="my-2 h-4 w-40" />
        <div className="flex w-full flex-col items-center gap-3 border-t border-border pt-3">
          <Skeleton className="h-12.5 w-full rounded-xl max-md:h-13.5" />
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </div>
  )
}

/**
 * The rank shop (owner's design, Claude Design "Asztali – Rangok"): every rank
 * on sale as a card, the details dialog for its text, and the purchase dialog. The
 * ranks come from GET /api/ranks (the database), the balance from GET
 * /api/me/stats and what the player has of each rank from GET /api/me/ranks.
 */
export function RanksPage() {
  const shop = useRanks()
  const ranks = shop.data
  const { data: mine, isFetched, failureCount } = useMyRanks()
  // The cards wait for what the player has (or its first failure): coming later, it would move the buttons under a finger.
  const mineKnown = isFetched || failureCount > 0
  const balance = useMyBalance()
  // Failed = answered without data. Not isError: TanStack v5 makes a refetch of a failed query without data
  // pending again, which swapped "Újrapróbálás" for skeletons mid-retry.
  const ranksFailed = !ranks && shop.isFetched
  const now = useServerNow()
  const details = useRankDialog(ranks)
  const purchase = useRankDialog(ranks)
  // The bar keeps the old balance until the purchase popup is gone, so the runes are seen leaving, not behind the popup.
  const [barBalance, setBarBalance] = useState(balance)
  if (purchase.rank === null && barBalance !== balance) setBarBalance(balance)
  /** A new id for every opened purchase popup, and the same for each press of Igen in it (useBuyRank). */
  const [asked, setAsked] = useState<{ id: string; sentBefore?: SentPurchase }>({ id: '' })
  /** The purchases nobody told the end of: one asked for again is the same purchase, never charged twice (like Átutalás). */
  const unanswered = useUnanswered<SentPurchase>('purchases')
  // The card's button that opened the details, and where the purchase's focus goes back to: a purchase started in the
  // details returns to that button, since the one that opened it is gone by then. Refs, not state: they must outlive
  // the closing purchase.
  const detailsTrigger = useRef<HTMLElement | null>(null)
  const purchaseReturn = useRef<HTMLElement | null>(null)

  // Any card with a season or owned line: the others keep its place, so the cards stay alike.
  const statusRow = ranks?.some((rank) => hasStatus(rank, ownershipOf(rank, mine, now))) ?? false

  const buy = (rank: Rank, days: number | null, fromDetails = false) => {
    purchaseReturn.current = fromDetails ? detailsTrigger.current : null
    details.close()
    const sentBefore = unanswered.writes.find((one) => one.group === rank.group && one.days === days)
    setAsked({ id: sentBefore?.id ?? crypto.randomUUID(), sentBefore })
    purchase.show(rank.group, days)
  }

  return (
    <div className="flex flex-col gap-5 lg:mt-6">
      <PageTitle>Rangok</PageTitle>

      <BalanceBar balance={barBalance} sticky>
        <RankInfo />
      </BalanceBar>

      {ranks?.length === 0 ? (
        // A fresh database, or every rank removed in the management section.
        <Panel as="section" className="flex flex-col p-0">
          <EmptyState icon={faHatWizard} title="Most nincs megvásárolható rang" text="Nézz vissza később." />
        </Panel>
      ) : ranks && mineKnown ? (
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
          <LoadError message="A rangokat most nem sikerült betölteni." query={shop} />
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
        dialog={details}
        mine={mine}
        balance={balance}
        now={now}
        onBuy={(days) => {
          // Not while it fades out: its rank may have just gone off sale, and the popup would ask about the one before it.
          if (details.rank && details.open && details.onSale) buy(details.rank, days, true)
        }}
      />
      <PurchaseDialog
        dialog={purchase}
        purchaseId={asked.id}
        sentBefore={asked.sentBefore}
        mine={mine}
        balance={balance}
        now={now}
        finalFocus={() => purchaseReturn.current ?? true}
      />
    </div>
  )
}
